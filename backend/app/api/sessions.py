"""Session management API — create, fetch, and end sessions."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.audit import logger as audit
from app.db.models import Session, Turn
from app.db.session import AsyncSessionLocal

router = APIRouter(prefix="/sessions", tags=["sessions"])


class CreateSessionRequest(BaseModel):
    customer_id: str | None = Field(None, max_length=100)
    user_agent: str | None = Field(None, max_length=500)
    locale: str = "en-IN"


@router.post("")
async def create_session(payload: CreateSessionRequest) -> dict:
    """Create a new session row. Returns {id, customer_id, started_at}."""
    async with AsyncSessionLocal() as db:
        session = Session(
            customer_id=payload.customer_id,
            user_agent=payload.user_agent,
            locale=payload.locale,
        )
        db.add(session)
        await db.flush()   # populate id from server default
        await db.refresh(session)
        session_id = session.id
        customer_id = session.customer_id
        started_at = session.started_at
        await db.commit()

    await audit.log(
        "session.start",
        session_id=str(session_id),
        payload={
            "customer_id": customer_id,
            "locale": payload.locale,
        },
    )

    return {
        "id": str(session_id),
        "customer_id": customer_id,
        "started_at": started_at.isoformat() if started_at else None,
        "locale": payload.locale,
    }


@router.get("/{session_id}")
async def get_session(session_id: str) -> dict:
    """Return session metadata plus the last 50 turns."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Session).where(Session.id == session_id)
        )
        session = result.scalar_one_or_none()
        if session is None:
            raise HTTPException(status_code=404, detail="Session not found")

        turns_result = await db.execute(
            select(Turn)
            .where(Turn.session_id == session_id)
            .order_by(Turn.created_at.desc())
            .limit(50)
        )
        turns = turns_result.scalars().all()

    return {
        "id": str(session.id),
        "customer_id": session.customer_id,
        "started_at": session.started_at.isoformat() if session.started_at else None,
        "ended_at": session.ended_at.isoformat() if session.ended_at else None,
        "locale": session.locale,
        "turns": [
            {
                "id": str(t.id),
                "role": t.role,
                "text": t.text,
                "visual_payload": t.visual_payload,
                "provider_used": t.provider_used,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in reversed(turns)
        ],
    }


@router.delete("/{session_id}")
async def end_session(session_id: str) -> dict:
    """Mark a session as ended."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Session).where(Session.id == session_id)
        )
        session = result.scalar_one_or_none()
        if session is None:
            raise HTTPException(status_code=404, detail="Session not found")

        session.ended_at = datetime.now(timezone.utc)
        await db.commit()

    await audit.log(
        "session.end",
        session_id=session_id,
    )

    return {"id": session_id, "ended": True}
