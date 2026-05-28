"""Gated action confirmation endpoint."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.tools.registry import execute_tool, GatedConfirmationInvalid, ToolContext

router = APIRouter(prefix="/sessions", tags=["confirm"])


class ConfirmRequest(BaseModel):
    token: str
    tool: str
    args: dict


@router.post("/{session_id}/confirm")
async def confirm_gated(session_id: str, payload: ConfirmRequest) -> dict:
    """Confirm a pending gated action. Executes the tool with the provided token."""
    ctx = ToolContext(
        session_id=session_id,
        gated_confirmation_token=payload.token,
    )

    try:
        result = await execute_tool(payload.tool, payload.args, ctx)
    except GatedConfirmationInvalid as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Gated confirmation failed: {exc}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Tool execution failed: {exc}",
        ) from exc

    return {"confirmed": True, "result": result if isinstance(result, dict) else {}}
