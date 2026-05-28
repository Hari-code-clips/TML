"""Auth API — OTP, JWT sessions, DPDP consent, data portability.

Routes:
  POST /api/auth/otp/request    — issue OTP
  POST /api/auth/otp/verify     — verify OTP, issue tokens
  GET  /api/auth/me             — current customer profile
  POST /api/auth/refresh        — rotate refresh token
  POST /api/auth/logout         — invalidate refresh token
  GET  /api/auth/consent        — latest consent record
  POST /api/auth/consent        — record consent
  POST /api/auth/data/export    — DPDP data portability (returns job_id)
  DELETE /api/auth/data         — DPDP right to be forgotten
"""

from __future__ import annotations

import re
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, field_validator
import jwt as pyjwt
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.auth import service as auth_service
from app.auth.consent import (
    delete_customer_data,
    export_data,
    get_latest_consent,
    record_consent,
)
from app.auth.dependencies import get_current_customer
from app.auth.jwt_tokens import decode_token
from app.db.models import Customer

router = APIRouter(prefix="/auth", tags=["auth"])

limiter = Limiter(key_func=get_remote_address)

_PHONE_RE = re.compile(r"^[+\d\s\-().]{7,20}$")


def _strip_dangerous(value: str) -> str:
    """Remove HTML tags and control characters."""
    # Strip HTML tags
    clean = re.sub(r"<[^>]+>", "", value)
    # Strip control characters (except newline/tab for text fields)
    clean = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", clean)
    return clean.strip()


class OtpRequestBody(BaseModel):
    phone: str

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        v = _strip_dangerous(v)
        if not _PHONE_RE.match(v):
            raise ValueError("Invalid phone number format")
        return v


class OtpVerifyBody(BaseModel):
    phone: str
    code: str

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        v = _strip_dangerous(v)
        if not _PHONE_RE.match(v):
            raise ValueError("Invalid phone number format")
        return v

    @field_validator("code")
    @classmethod
    def validate_code(cls, v: str) -> str:
        v = v.strip()
        if not re.match(r"^\d{6}$", v):
            raise ValueError("OTP code must be 6 digits")
        return v


class RefreshBody(BaseModel):
    refresh_token: str


class ConsentBody(BaseModel):
    data_processing: bool
    marketing: bool
    third_party: bool


# ---------------------------------------------------------------------------
# POST /api/auth/otp/request
# ---------------------------------------------------------------------------


@router.post("/otp/request")
@limiter.limit("3/minute")
async def otp_request(request: Request, body: OtpRequestBody) -> dict[str, Any]:
    """Issue an OTP for the given phone number."""
    result = await auth_service.request_otp(body.phone)
    return result


# ---------------------------------------------------------------------------
# POST /api/auth/otp/verify
# ---------------------------------------------------------------------------


@router.post("/otp/verify")
@limiter.limit("5/minute")
async def otp_verify(request: Request, body: OtpVerifyBody) -> dict[str, Any]:
    """Verify OTP and issue access + refresh tokens."""
    try:
        result = await auth_service.verify_otp_and_issue_tokens(body.phone, body.code)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    return result


# ---------------------------------------------------------------------------
# GET /api/auth/me
# ---------------------------------------------------------------------------


@router.get("/me")
async def get_me(
    current_customer: Annotated[Customer, Depends(get_current_customer)],
) -> dict[str, Any]:
    """Return current customer profile."""
    return {
        "id": current_customer.id,
        "name": current_customer.name,
        "email": current_customer.email,
        "city": current_customer.city,
        "role": current_customer.role,
        "entity": current_customer.entity,
        "language": current_customer.language,
    }


# ---------------------------------------------------------------------------
# POST /api/auth/refresh
# ---------------------------------------------------------------------------


@router.post("/refresh")
async def refresh(body: RefreshBody) -> dict[str, Any]:
    """Rotate refresh token. Returns new access + refresh token pair."""
    try:
        result = await auth_service.refresh_tokens(body.refresh_token)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    return result


# ---------------------------------------------------------------------------
# POST /api/auth/logout
# ---------------------------------------------------------------------------


@router.post("/logout", status_code=204)
async def logout(
    body: RefreshBody,
) -> None:
    """Invalidate the given refresh token."""
    try:
        claims = decode_token(body.refresh_token)
        jti = claims.get("jti", "")
        if jti:
            await auth_service.logout(jti)
    except pyjwt.PyJWTError:
        # Even if token is invalid, respond 204 — don't leak info
        pass


# ---------------------------------------------------------------------------
# GET /api/auth/consent
# ---------------------------------------------------------------------------


@router.get("/consent")
async def get_consent(
    current_customer: Annotated[Customer, Depends(get_current_customer)],
) -> dict[str, Any]:
    """Return the latest consent record for the current customer."""
    record = await get_latest_consent(current_customer.id)
    if record is None:
        return {"customer_id": current_customer.id, "consent": None}
    return {"customer_id": current_customer.id, "consent": record}


# ---------------------------------------------------------------------------
# POST /api/auth/consent
# ---------------------------------------------------------------------------


@router.post("/consent")
async def post_consent(
    body: ConsentBody,
    request: Request,
    current_customer: Annotated[Customer, Depends(get_current_customer)],
) -> dict[str, Any]:
    """Record DPDP consent for the current customer."""
    ip = request.client.host if request.client else None
    ua = request.headers.get("user-agent")
    record = await record_consent(
        customer_id=current_customer.id,
        data_processing=body.data_processing,
        marketing=body.marketing,
        third_party=body.third_party,
        ip_address=ip,
        user_agent=ua,
    )
    return record


# ---------------------------------------------------------------------------
# POST /api/auth/data/export
# ---------------------------------------------------------------------------


@router.post("/data/export")
async def data_export(
    current_customer: Annotated[Customer, Depends(get_current_customer)],
) -> dict[str, Any]:
    """DPDP right to portability — returns a job_id for async processing."""
    job_id = await export_data(current_customer.id)
    return {"job_id": job_id, "status": "queued"}


# ---------------------------------------------------------------------------
# DELETE /api/auth/data
# ---------------------------------------------------------------------------


@router.delete("/data", status_code=200)
async def data_delete(
    current_customer: Annotated[Customer, Depends(get_current_customer)],
) -> dict[str, Any]:
    """DPDP right to be forgotten — anonymize and delete this customer's data."""
    result = await delete_customer_data(current_customer.id)
    return result
