"""Tool registry with reversibility enforcement per ARCHITECTURE.md §4.

Every tool in the system must be registered here. Reversibility tags are
enforced at this layer — agents cannot bypass a GATED tag by omitting the
confirmation token; they will always receive a GatedPending sentinel instead.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Any, Awaitable, Callable, Type

from pydantic import BaseModel

from app.audit import logger as audit


# ---------------------------------------------------------------------------
# Reversibility taxonomy
# ---------------------------------------------------------------------------


class ReversibilityTag(str, Enum):
    READ_ONLY = "read_only"    # green  — runs immediately, no side-effects
    REVERSIBLE = "reversible"  # amber  — runs, undo window applies
    GATED = "gated"            # red    — requires explicit user confirmation


# ---------------------------------------------------------------------------
# Tool descriptor
# ---------------------------------------------------------------------------


@dataclass
class Tool:
    name: str
    description: str
    parameters: Type[BaseModel]
    reversibility: ReversibilityTag
    handler: Callable[..., Awaitable[dict]]
    owner_agent: str


# ---------------------------------------------------------------------------
# Context passed to execute_tool by callers (sub-agents / tests)
# ---------------------------------------------------------------------------


class ToolContext(BaseModel):
    session_id: str | None = None
    turn_id: str | None = None
    customer_id: str | None = None
    # When confirming a gated tool, the caller echoes the token back.
    gated_confirmation_token: str | None = None


# ---------------------------------------------------------------------------
# Sentinel returned when a GATED tool is invoked without a confirmation token
# ---------------------------------------------------------------------------


class GatedPending(BaseModel):
    status: str = "gated_pending"
    tool: str
    args: dict
    summary: str   # human-readable, shown in the confirmation prompt
    token: str     # the token the UI must echo back to confirm
    expires_in_seconds: int = 300


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------


class GatedConfirmationInvalid(Exception):
    """Raised when a gated confirmation token is missing, expired, or consumed."""


class ToolNotRegistered(Exception):
    """Raised when execute_tool is called with an unknown tool name."""


# ---------------------------------------------------------------------------
# GatedTokenStore interface + implementations
# ---------------------------------------------------------------------------


class GatedTokenStore(ABC):
    """Abstract interface for persisting gated confirmation tokens."""

    @abstractmethod
    async def issue(
        self,
        token: str,
        session_id: str,
        tool_name: str,
        args_hash: str,
        expires_at: datetime,
    ) -> None:
        """Persist a new token row."""

    @abstractmethod
    async def consume_if_valid(
        self,
        token: str,
        tool_name: str,
        args_hash: str,
    ) -> bool:
        """Verify token matches tool_name + args_hash, is not consumed, and is not expired.

        If valid, marks consumed_at = now() and returns True.
        Returns False if invalid/expired/consumed (caller should raise GatedConfirmationInvalid).
        """


class InMemoryGatedTokenStore(GatedTokenStore):
    """In-memory implementation used for tests and local dev without Postgres."""

    def __init__(self) -> None:
        # token -> {session_id, tool_name, args_hash, expires_at, consumed_at}
        self._store: dict[str, dict[str, Any]] = {}

    async def issue(
        self,
        token: str,
        session_id: str,
        tool_name: str,
        args_hash: str,
        expires_at: datetime,
    ) -> None:
        self._store[token] = {
            "session_id": session_id,
            "tool_name": tool_name,
            "args_hash": args_hash,
            "expires_at": expires_at,
            "consumed_at": None,
        }

    async def consume_if_valid(
        self,
        token: str,
        tool_name: str,
        args_hash: str,
    ) -> bool:
        row = self._store.get(token)
        if row is None:
            return False
        now = datetime.now(timezone.utc)
        # Normalise expires_at to UTC-aware for comparison
        exp = row["expires_at"]
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp < now:
            return False
        if row["consumed_at"] is not None:
            return False
        if row["tool_name"] != tool_name or row["args_hash"] != args_hash:
            return False
        row["consumed_at"] = now
        return True


class PostgresGatedTokenStore(GatedTokenStore):
    """Production implementation backed by the gated_tokens table."""

    async def issue(
        self,
        token: str,
        session_id: str,
        tool_name: str,
        args_hash: str,
        expires_at: datetime,
    ) -> None:
        from app.db.models import GatedToken
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            row = GatedToken(
                token=token,
                session_id=session_id,
                tool_name=tool_name,
                args_hash=args_hash,
                expires_at=expires_at,
            )
            session.add(row)
            await session.commit()

    async def consume_if_valid(
        self,
        token: str,
        tool_name: str,
        args_hash: str,
    ) -> bool:
        from sqlalchemy import select

        from app.db.models import GatedToken
        from app.db.session import AsyncSessionLocal

        async with AsyncSessionLocal() as session:
            result = await session.execute(
                select(GatedToken).where(GatedToken.token == token)
            )
            row: GatedToken | None = result.scalar_one_or_none()
            if row is None:
                return False
            now = datetime.now(timezone.utc)
            exp = row.expires_at
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp < now:
                return False
            if row.consumed_at is not None:
                return False
            if row.tool_name != tool_name or row.args_hash != args_hash:
                return False
            row.consumed_at = now
            await session.commit()
            return True


# ---------------------------------------------------------------------------
# Module-level registry + default store
# ---------------------------------------------------------------------------

TOOL_REGISTRY: dict[str, Tool] = {}

# Default store — overridden in tests via _set_token_store()
_token_store: GatedTokenStore = PostgresGatedTokenStore()


# ---------------------------------------------------------------------------
# READ_ONLY tool-result cache
#
# Catalog / RTO / EMI-quote-style tools are deterministic in their args — the
# answer for the same (tool, args) tuple is stable for at least a few seconds.
# Caching the response shaves real latency off every multi-tool turn:
#   - Discovery + Configure turns hit `get_models` + `get_variant` repeatedly
#   - The synthesizer chains often re-call `get_on_road_price` per variant
# We only cache READ_ONLY; REVERSIBLE/GATED bypass the cache because their
# whole purpose is to mutate state.
# ---------------------------------------------------------------------------

_READ_ONLY_CACHE: dict[str, tuple[dict, float]] = {}  # key -> (result, expires_at_monotonic)
_READ_ONLY_CACHE_TTL_S = 90.0
_READ_ONLY_CACHE_MAX = 512  # soft cap; oldest entry evicted on overflow
_READ_ONLY_CACHE_STATS = {"hits": 0, "misses": 0, "stores": 0}


def _cache_key(tool_name: str, args_hash: str) -> str:
    return f"{tool_name}::{args_hash}"


def _cache_get(tool_name: str, args_hash: str) -> dict | None:
    entry = _READ_ONLY_CACHE.get(_cache_key(tool_name, args_hash))
    if entry is None:
        return None
    result, expires_at = entry
    if time.monotonic() > expires_at:
        # Lazy expiry — drop the stale entry.
        _READ_ONLY_CACHE.pop(_cache_key(tool_name, args_hash), None)
        return None
    return result


def _cache_set(tool_name: str, args_hash: str, result: dict) -> None:
    if len(_READ_ONLY_CACHE) >= _READ_ONLY_CACHE_MAX:
        # Evict the oldest 5% so we don't thrash on a single store.
        n = max(1, _READ_ONLY_CACHE_MAX // 20)
        for key in list(_READ_ONLY_CACHE.keys())[:n]:
            _READ_ONLY_CACHE.pop(key, None)
    _READ_ONLY_CACHE[_cache_key(tool_name, args_hash)] = (
        result,
        time.monotonic() + _READ_ONLY_CACHE_TTL_S,
    )


def get_tool_cache_stats() -> dict:
    """Snapshot of cache counters — wired into admin/observability later."""
    return {
        **_READ_ONLY_CACHE_STATS,
        "size": len(_READ_ONLY_CACHE),
        "ttl_seconds": _READ_ONLY_CACHE_TTL_S,
    }


def clear_tool_cache() -> None:
    """Drop every cached entry. Used by tests / a kill-switch endpoint."""
    _READ_ONLY_CACHE.clear()
    _READ_ONLY_CACHE_STATS["hits"] = 0
    _READ_ONLY_CACHE_STATS["misses"] = 0
    _READ_ONLY_CACHE_STATS["stores"] = 0


def _set_token_store(store: GatedTokenStore) -> None:
    """Replace the default token store (used by tests)."""
    global _token_store
    _token_store = store


# ---------------------------------------------------------------------------
# Registry management functions
# ---------------------------------------------------------------------------


def register_tool(tool: Tool) -> None:
    """Register a tool. Raises ValueError if a tool with the same name exists."""
    if tool.name in TOOL_REGISTRY:
        raise ValueError(f"Tool '{tool.name}' is already registered.")
    TOOL_REGISTRY[tool.name] = tool


def get_tool(name: str) -> Tool | None:
    """Return the Tool descriptor for `name`, or None if not registered."""
    return TOOL_REGISTRY.get(name)


def list_tools_for_agent(agent_name: str) -> list[Tool]:
    """Return all tools owned by `agent_name`."""
    return [t for t in TOOL_REGISTRY.values() if t.owner_agent == agent_name]


def list_all_tools() -> list[Tool]:
    """Return every registered tool."""
    return list(TOOL_REGISTRY.values())


# ---------------------------------------------------------------------------
# Canonical args hash
# ---------------------------------------------------------------------------


def _canonical_args_hash(args: dict) -> str:
    """SHA-256 of the canonical JSON representation of args (sorted keys)."""
    canonical = json.dumps(args, sort_keys=True, ensure_ascii=True, default=str)
    return hashlib.sha256(canonical.encode()).hexdigest()


# ---------------------------------------------------------------------------
# Human-readable summary for GatedPending
# ---------------------------------------------------------------------------


def _gated_summary(tool_name: str, args: dict) -> str:
    """Build a human-readable summary for the gated confirmation prompt."""
    # Tool-specific summaries
    if tool_name == "reserve_vehicle":
        model = args.get("model_id", "vehicle")
        deposit = args.get("deposit_inr", 0)
        city = args.get("city", "")
        return f"Reserve {model} in {city} for ₹{deposit:,}"
    if tool_name == "draft_subscription_contract":
        model = args.get("model_id", "vehicle")
        tenure = args.get("tenure_months", 24)
        return f"Draft subscription contract for {model} ({tenure} months)"
    if tool_name == "dispatch_rsa":
        nature = args.get("nature", "breakdown")
        return f"Dispatch RSA for {nature}"
    # Generic fallback
    arg_str = ", ".join(f"{k}={v}" for k, v in list(args.items())[:3])
    return f"Confirm {tool_name}({arg_str})"


# ---------------------------------------------------------------------------
# Core execute_tool
# ---------------------------------------------------------------------------


async def execute_tool(
    name: str,
    args: dict,
    ctx: ToolContext,
) -> dict | GatedPending:
    """Execute a registered tool with reversibility enforcement.

    Behavior per ReversibilityTag:
      READ_ONLY  — run immediately, audit tool.invoke + tool.result.
      REVERSIBLE — run immediately, audit tool.invoke + tool.result; if the
                   handler returns a dict with booking_id, no extra DB write is
                   performed at this layer (handler owns its booking row).
      GATED      — if no token: issue token, return GatedPending sentinel.
                   if valid token: verify, mark consumed, run handler.
                   if invalid/expired/consumed token: raise GatedConfirmationInvalid.

    Raises ToolNotRegistered if the tool is not in the registry.
    """
    tool = TOOL_REGISTRY.get(name)
    if tool is None:
        raise ToolNotRegistered(f"Tool '{name}' is not registered.")

    # -----------------------------------------------------------------------
    # GATED path — token gating before any handler execution
    # -----------------------------------------------------------------------
    if tool.reversibility == ReversibilityTag.GATED:
        args_hash = _canonical_args_hash(args)

        if ctx.gated_confirmation_token is None:
            # Issue a new token and surface the pending action
            token = secrets.token_urlsafe(24)
            expires_at = datetime.now(timezone.utc) + timedelta(seconds=300)

            await _token_store.issue(
                token=token,
                session_id=ctx.session_id or "",
                tool_name=name,
                args_hash=args_hash,
                expires_at=expires_at,
            )

            await audit.log(
                "gated.surfaced",
                session_id=ctx.session_id,
                turn_id=ctx.turn_id,
                tool=name,
                reversibility=tool.reversibility.value,
                payload={"token": token, "args": args},
            )

            return GatedPending(
                tool=name,
                args=args,
                summary=_gated_summary(name, args),
                token=token,
                expires_in_seconds=300,
            )

        # Token provided — verify it
        valid = await _token_store.consume_if_valid(
            token=ctx.gated_confirmation_token,
            tool_name=name,
            args_hash=args_hash,
        )
        if not valid:
            await audit.log(
                "gated.cancelled",
                session_id=ctx.session_id,
                turn_id=ctx.turn_id,
                tool=name,
                payload={"token": ctx.gated_confirmation_token, "reason": "invalid_or_expired"},
            )
            # Record gated_cancelled outcome (best-effort, non-blocking)
            try:
                import app.outcomes.recorder as _outcomes_mod
                _outcomes_mod.record_outcome_nowait(
                    customer_id=ctx.customer_id,
                    session_id=ctx.session_id,
                    turn_id=ctx.turn_id,
                    agent=tool.owner_agent,
                    intent=name,
                    action=name,
                    outcome_type="gated_cancelled",
                    outcome_value=0.0,
                    meta={"token": ctx.gated_confirmation_token, "reason": "invalid_or_expired"},
                )
            except Exception:
                pass
            raise GatedConfirmationInvalid(
                f"Gated confirmation token is invalid, expired, or already consumed "
                f"for tool '{name}'."
            )

        await audit.log(
            "gated.confirmed",
            session_id=ctx.session_id,
            turn_id=ctx.turn_id,
            tool=name,
            reversibility=tool.reversibility.value,
            payload={"token": ctx.gated_confirmation_token, "args": args},
        )
        # Record gated_confirmed outcome (best-effort, non-blocking)
        try:
            import app.outcomes.recorder as _outcomes_mod
            _outcomes_mod.record_outcome_nowait(
                customer_id=ctx.customer_id,
                session_id=ctx.session_id,
                turn_id=ctx.turn_id,
                agent=tool.owner_agent,
                intent=name,
                action=name,
                outcome_type="gated_confirmed",
                outcome_value=1.0,
                meta={"args": args},
            )
        except Exception:
            pass

    # -----------------------------------------------------------------------
    # READ_ONLY cache lookup — short-circuit before the handler runs.
    # Cache misses fall through to the normal invoke + handler + audit path
    # and the result is stored on success.
    # -----------------------------------------------------------------------
    cache_args_hash: str | None = None
    if tool.reversibility == ReversibilityTag.READ_ONLY:
        cache_args_hash = _canonical_args_hash(args)
        cached = _cache_get(name, cache_args_hash)
        if cached is not None:
            _READ_ONLY_CACHE_STATS["hits"] += 1
            await audit.log(
                "tool.cache.hit",
                session_id=ctx.session_id,
                turn_id=ctx.turn_id,
                tool=name,
                reversibility=tool.reversibility.value,
                latency_ms=0,
                payload={"args_hash": cache_args_hash[:12]},
            )
            return cached
        _READ_ONLY_CACHE_STATS["misses"] += 1

    # -----------------------------------------------------------------------
    # Invoke the handler (READ_ONLY, REVERSIBLE, and GATED post-confirmation)
    # -----------------------------------------------------------------------
    await audit.log(
        "tool.invoke",
        session_id=ctx.session_id,
        turn_id=ctx.turn_id,
        tool=name,
        reversibility=tool.reversibility.value,
        payload={"args": args},
    )

    start_ms = time.monotonic()
    try:
        result = await tool.handler(**args)
    except Exception as exc:
        latency_ms = int((time.monotonic() - start_ms) * 1000)
        await audit.log(
            "tool.error",
            session_id=ctx.session_id,
            turn_id=ctx.turn_id,
            tool=name,
            reversibility=tool.reversibility.value,
            latency_ms=latency_ms,
            payload={"error": str(exc), "args": args},
        )
        raise

    latency_ms = int((time.monotonic() - start_ms) * 1000)

    await audit.log(
        "tool.result",
        session_id=ctx.session_id,
        turn_id=ctx.turn_id,
        tool=name,
        reversibility=tool.reversibility.value,
        latency_ms=latency_ms,
        payload={"result_keys": list(result.keys()) if isinstance(result, dict) else []},
    )

    # Store successful READ_ONLY results for the TTL window.
    if cache_args_hash is not None and isinstance(result, dict):
        _cache_set(name, cache_args_hash, result)
        _READ_ONLY_CACHE_STATS["stores"] += 1

    return result
