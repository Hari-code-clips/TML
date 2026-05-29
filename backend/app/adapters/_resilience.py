"""Circuit-breaker + retry seam for adapter calls.

The adapters under `app/adapters/` are currently deterministic mocks, but
the production swap path is exactly this — each adapter call goes through
`with_resilience`, which:

1. **Retries** transient failures with jittered exponential backoff
   (300ms · 600ms · 1200ms by default; cap of 3 attempts).
2. **Trips a circuit breaker** per (adapter_name, function_name) pair when
   failures cross a threshold (5 failures in a 30s rolling window). While
   the breaker is OPEN, calls fast-fail with `AdapterCircuitOpen` for the
   recovery window (45s), after which a single trial call probes recovery
   (HALF_OPEN). One success closes the breaker.

The breaker is fully in-process — that's correct for a single-replica
backend. A Redis-backed implementation would slot in by replacing the
`_BREAKERS` dict with a Redis-aware accessor; the public API stays the
same.

Usage:

    from app.adapters._resilience import with_resilience

    @with_resilience(name="tata_capital.get_emi_quote")
    async def get_emi_quote(...):
        # talk to mock or real HTTP
        ...

`name` is required (and arbitrary) — it identifies the breaker. Tune
thresholds per call site via the optional kwargs.
"""

from __future__ import annotations

import asyncio
import random
import time
from collections import deque
from dataclasses import dataclass, field
from enum import Enum
from functools import wraps
from typing import Any, Awaitable, Callable, TypeVar

import structlog

_log = structlog.get_logger(__name__)


# ---------------------------------------------------------------------------
# Public exception
# ---------------------------------------------------------------------------


class AdapterCircuitOpen(RuntimeError):
    """Raised when the breaker for a downstream is OPEN."""


# ---------------------------------------------------------------------------
# Breaker state
# ---------------------------------------------------------------------------


class CircuitState(str, Enum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"


@dataclass
class _CircuitBreaker:
    name: str
    failure_threshold: int = 5
    failure_window_s: float = 30.0
    recovery_timeout_s: float = 45.0
    state: CircuitState = CircuitState.CLOSED
    failures: deque[float] = field(default_factory=deque)
    opened_at: float = 0.0

    def on_failure(self) -> None:
        now = time.monotonic()
        self.failures.append(now)
        # Drop failures outside the window.
        cutoff = now - self.failure_window_s
        while self.failures and self.failures[0] < cutoff:
            self.failures.popleft()
        if (
            self.state != CircuitState.OPEN
            and len(self.failures) >= self.failure_threshold
        ):
            self.state = CircuitState.OPEN
            self.opened_at = now
            _log.warning(
                "adapter.circuit.open",
                breaker=self.name,
                recent_failures=len(self.failures),
                window_s=self.failure_window_s,
                recovery_in_s=self.recovery_timeout_s,
            )

    def on_success(self) -> None:
        if self.state in (CircuitState.HALF_OPEN, CircuitState.OPEN):
            _log.info("adapter.circuit.close", breaker=self.name)
        self.state = CircuitState.CLOSED
        self.failures.clear()
        self.opened_at = 0.0

    def allow_request(self) -> bool:
        """True if the wrapped call should be attempted."""
        if self.state == CircuitState.CLOSED:
            return True
        if self.state == CircuitState.OPEN:
            elapsed = time.monotonic() - self.opened_at
            if elapsed >= self.recovery_timeout_s:
                # Transition to HALF_OPEN — let one probe through.
                self.state = CircuitState.HALF_OPEN
                _log.info("adapter.circuit.half_open", breaker=self.name)
                return True
            return False
        if self.state == CircuitState.HALF_OPEN:
            # Only one probe in flight at a time would be ideal, but lock-
            # free for now — accuracy beats serialisation here.
            return True
        return True


# Module-level breaker registry. Keyed by the `name` passed to with_resilience.
_BREAKERS: dict[str, _CircuitBreaker] = {}
_BREAKER_LOCK = asyncio.Lock()


async def _get_or_create_breaker(name: str, **opts: Any) -> _CircuitBreaker:
    breaker = _BREAKERS.get(name)
    if breaker is not None:
        return breaker
    async with _BREAKER_LOCK:
        if name not in _BREAKERS:
            _BREAKERS[name] = _CircuitBreaker(name=name, **opts)
        return _BREAKERS[name]


def get_breaker_snapshot() -> dict[str, dict[str, Any]]:
    """Snapshot of every known breaker — feeds admin observability."""
    return {
        name: {
            "state": b.state.value,
            "recent_failures": len(b.failures),
            "failure_threshold": b.failure_threshold,
            "failure_window_s": b.failure_window_s,
            "recovery_timeout_s": b.recovery_timeout_s,
            "opened_at_monotonic": b.opened_at if b.state == CircuitState.OPEN else None,
        }
        for name, b in _BREAKERS.items()
    }


def reset_all_breakers() -> None:
    """Test helper — close every breaker and clear failure history."""
    for b in _BREAKERS.values():
        b.on_success()


# ---------------------------------------------------------------------------
# Decorator
# ---------------------------------------------------------------------------


T = TypeVar("T")
AsyncFn = Callable[..., Awaitable[T]]


def with_resilience(
    name: str,
    *,
    max_attempts: int = 3,
    base_backoff_s: float = 0.3,
    backoff_factor: float = 2.0,
    jitter_s: float = 0.15,
    failure_threshold: int = 5,
    failure_window_s: float = 30.0,
    recovery_timeout_s: float = 45.0,
    retryable: tuple[type[BaseException], ...] = (Exception,),
    non_retryable: tuple[type[BaseException], ...] = (
        AdapterCircuitOpen,
        TypeError,
        ValueError,
    ),
) -> Callable[[AsyncFn[T]], AsyncFn[T]]:
    """Wrap an async adapter call with retry + circuit-breaker behaviour.

    Args:
        name: Identifier for the breaker (must be unique per logical
              downstream). Suggested format: ``"<adapter>.<function>"``.
        max_attempts: Total attempts including the first try.
        base_backoff_s: First retry sleep (before jitter).
        backoff_factor: Multiplier per attempt.
        jitter_s: ± uniform jitter added to each backoff to avoid thundering
                  herds when many turns retry simultaneously.
        failure_threshold / failure_window_s / recovery_timeout_s: tuning
                  for the breaker. Defaults: 5 failures in 30s opens the
                  circuit; recovery probe after 45s.
        retryable / non_retryable: Exception classes the wrapper will / will
                  not retry. `non_retryable` is checked first so guard
                  errors like TypeError surface immediately.
    """

    def decorator(fn: AsyncFn[T]) -> AsyncFn[T]:
        @wraps(fn)
        async def wrapped(*args: Any, **kwargs: Any) -> T:
            breaker = await _get_or_create_breaker(
                name,
                failure_threshold=failure_threshold,
                failure_window_s=failure_window_s,
                recovery_timeout_s=recovery_timeout_s,
            )

            if not breaker.allow_request():
                raise AdapterCircuitOpen(
                    f"Circuit '{name}' is OPEN — fast-failing without calling the adapter."
                )

            last_exc: BaseException | None = None
            for attempt in range(1, max_attempts + 1):
                try:
                    result = await fn(*args, **kwargs)
                except non_retryable:
                    breaker.on_failure()
                    raise
                except retryable as exc:
                    last_exc = exc
                    breaker.on_failure()
                    if attempt >= max_attempts:
                        _log.warning(
                            "adapter.retries.exhausted",
                            breaker=name,
                            attempts=attempt,
                            error=str(exc),
                        )
                        raise
                    backoff = base_backoff_s * (backoff_factor ** (attempt - 1))
                    sleep_for = backoff + random.uniform(-jitter_s, jitter_s)
                    sleep_for = max(0.0, sleep_for)
                    _log.info(
                        "adapter.retry",
                        breaker=name,
                        attempt=attempt,
                        sleep_s=round(sleep_for, 3),
                        error=str(exc),
                    )
                    await asyncio.sleep(sleep_for)
                else:
                    breaker.on_success()
                    return result

            # Shouldn't reach here, but mypy-safe:
            assert last_exc is not None
            raise last_exc

        return wrapped

    return decorator
