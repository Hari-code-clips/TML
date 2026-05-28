"""BaseSubAgent — abstract base class for all sub-agents.

Subclasses set: name, system_prompt_path, tools, output_schema.
The invoke() base implementation handles the full tool-use loop.
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import TYPE_CHECKING, Type

from pydantic import BaseModel

from app.audit import logger as audit

if TYPE_CHECKING:
    from app.graphs.state import ConciergeState

from app.graphs.state import GatedAction, SubAgentOutput, ToolCall


class BaseSubAgent(ABC):
    """Abstract base for all sub-agents."""

    name: str
    system_prompt_path: str | None = None   # relative to agents/ directory
    tools: list[str] = []                    # tool names owned by this agent
    output_schema: Type[BaseModel]

    def _load_system_prompt(self) -> str:
        """Load the system prompt from markdown file."""
        if self.system_prompt_path is None:
            return f"You are the {self.name} specialist for Tata Motors."
        prompt_file = Path(__file__).parent / self.system_prompt_path
        if prompt_file.exists():
            return prompt_file.read_text(encoding="utf-8")
        return f"You are the {self.name} specialist for Tata Motors."

    def _get_tool_objects(self) -> list:
        """Return Tool objects for this agent's registered tools."""
        from app.tools.registry import TOOL_REGISTRY
        return [TOOL_REGISTRY[name] for name in self.tools if name in TOOL_REGISTRY]

    async def invoke(self, state: "ConciergeState") -> SubAgentOutput:
        """Main entry point. Runs tool-use loop and returns SubAgentOutput."""
        from app.providers import call_llm
        from app.tools.registry import execute_tool, GatedPending, ToolContext

        # NOTE: subagent.invoke / subagent.complete audit events are emitted by
        # the parent dispatch node (app.graphs.dispatch). Don't duplicate them here.
        t0 = time.monotonic()
        session_id = state.get("session_id")
        turn_id = state.get("turn_id")
        entities = state.get("extracted_entities", {})
        user_message = state.get("user_message", "")

        system_prompt = self._load_system_prompt()
        tool_objects = self._get_tool_objects()

        # Build the user turn with entities context
        entities_block = ""
        if entities:
            import json
            entities_block = f"\n\nExtracted entities:\n```json\n{json.dumps(entities, indent=2)}\n```"

        user_content = f"{user_message}{entities_block}"

        messages: list[dict] = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ]

        pending_confirmations: list[GatedAction] = []
        tool_calls_made: list[ToolCall] = []
        ctx = ToolContext(
            session_id=session_id,
            turn_id=turn_id,
            customer_id=state.get("customer_id"),
        )

        # Tool-use loop (max 3 iterations)
        MAX_ITERS = 3
        llm_response = None

        for _iteration in range(MAX_ITERS):
            llm_response = await call_llm(
                messages=messages,
                tools=tool_objects,
                response_schema=self.output_schema,
                temperature=0.4,
                state=dict(state),
            )

            if not llm_response.tool_calls:
                break

            # Execute tool calls
            tool_results_for_messages: list[dict] = []
            for tc in llm_response.tool_calls:
                tool_name = tc.get("name", "")
                tool_args = tc.get("args", {})
                tc_t0 = time.monotonic()

                try:
                    result = await execute_tool(tool_name, tool_args, ctx)
                    tc_latency = int((time.monotonic() - tc_t0) * 1000)

                    if isinstance(result, GatedPending):
                        # Surface as pending confirmation — do NOT continue the loop
                        pending_confirmations.append(GatedAction(
                            token=result.token,
                            tool=result.tool,
                            summary=result.summary,
                            expires_in_seconds=result.expires_in_seconds,
                        ))
                        tool_calls_made.append(ToolCall(
                            name=tool_name,
                            args=tool_args,
                            result={"status": "gated_pending"},
                            latency_ms=tc_latency,
                            reversibility="gated",
                        ))
                        # Don't add to tool_results_for_messages — skip re-invoke
                        continue

                    from app.tools.registry import TOOL_REGISTRY
                    tool_obj = TOOL_REGISTRY.get(tool_name)
                    reversibility = tool_obj.reversibility.value if tool_obj else "unknown"
                    tool_calls_made.append(ToolCall(
                        name=tool_name,
                        args=tool_args,
                        result=result if isinstance(result, dict) else {},
                        latency_ms=tc_latency,
                        reversibility=reversibility,
                    ))
                    tool_results_for_messages.append({
                        "role": "user",
                        "content": f"Tool result for {tool_name}: {result}",
                    })

                except Exception as exc:
                    tc_latency = int((time.monotonic() - tc_t0) * 1000)
                    tool_calls_made.append(ToolCall(
                        name=tool_name,
                        args=tool_args,
                        result=None,
                        error=str(exc),
                        latency_ms=tc_latency,
                        reversibility="unknown",
                    ))
                    tool_results_for_messages.append({
                        "role": "user",
                        "content": f"Tool error for {tool_name}: {exc}",
                    })

            if tool_results_for_messages:
                messages.extend(tool_results_for_messages)
            else:
                # All tool calls were gated — no need to re-invoke
                break

        # Parse structured output
        structured: dict = {}
        summary = ""
        visual_hint: str | None = None
        thinking: list[str] = []

        if llm_response:
            if llm_response.structured:
                structured = llm_response.structured
                # Extract visual_hint if present in structured data
                visual_hint = structured.pop("visual_hint", None) or structured.get("visual_hint")
                # Extract pending from structured (mock path)
                extra_pending = structured.pop("_pending_confirmations", [])
                for p in extra_pending:
                    pending_confirmations.append(GatedAction(**p))
                # Phase H — extract thinking bullets from structured (mock path)
                thinking = structured.pop("_thinking", [])
                # Build summary from structured
                summary = self._build_summary(structured, entities)
            elif llm_response.text:
                summary = llm_response.text[:500]

        # visual_hint for sales: check next_action / recommended_models
        if not visual_hint and structured:
            visual_hint = structured.get("visual_hint")

        # Phase H — fallback thinking trace if none was provided by mock/LLM
        if not thinking:
            thinking = [
                f"Processing {self.name} request",
                f"Analysed user intent from message",
                f"Generated structured response",
            ]

        return SubAgentOutput(
            summary=summary,
            structured=structured,
            visual_hint=visual_hint,
            pending_confirmations=pending_confirmations,
            tool_calls_made=tool_calls_made,
            partial=False,
            thinking=thinking,
        )

    def _build_summary(self, structured: dict, entities: dict) -> str:
        """Build a 1-3 sentence summary from structured output. Override in subclasses."""
        return f"{self.name.title()} agent completed successfully."
