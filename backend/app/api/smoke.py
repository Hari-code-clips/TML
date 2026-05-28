"""Smoke-test route used by verify_m1.sh — writes a test audit event."""

from fastapi import APIRouter

from app.audit import logger as audit

router = APIRouter()


@router.post("/_smoke/audit")
async def smoke_audit() -> dict:
    """Write a _smoke audit event and return ok — used by make verify-m1."""
    await audit.log("_smoke", payload={"source": "smoke"})
    return {"ok": True}
