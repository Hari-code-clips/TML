"""High-level auth service: request_otp, verify_otp, refresh, logout."""

from __future__ import annotations

import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import structlog
from sqlalchemy import select, update

from app.audit import logger as audit
from app.auth.otp import request_otp as _request_otp
from app.auth.otp import verify_otp as _verify_otp
from app.auth.jwt_tokens import (
    encode_access_token,
    encode_refresh_token,
    decode_token,
    REFRESH_TTL_DAYS,
)
from app.config import settings
from app.db.models import Customer, CustomerProfile, RefreshToken
from app.db.session import AsyncSessionLocal
from app.utils.redact import redact_phone

_log = structlog.get_logger(__name__)

# Admin phones read from env (comma-separated)
def _admin_phones() -> set[str]:
    raw = settings.admin_phone_numbers or ""
    return {p.strip() for p in raw.split(",") if p.strip()}


def _customer_id_hash(customer_id: str) -> str:
    return hashlib.sha256(customer_id.encode()).hexdigest()


async def _get_or_create_customer(phone: str) -> Customer:
    """Look up customer by phone; auto-create a prospect if not found."""
    admin_phones = _admin_phones()
    role = "admin" if phone in admin_phones else "customer"

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Customer).where(Customer.phone == phone)
        )
        customer = result.scalar_one_or_none()

        if customer is None:
            # Auto-onboard as prospect
            customer_id = f"cust_{uuid.uuid4().hex[:12]}"
            customer = Customer(
                id=customer_id,
                name=phone,  # Will be enriched later
                phone=phone,
                role=role,
            )
            db.add(customer)
            await db.flush()
            await db.refresh(customer)

            # Create a CustomerProfile row
            profile = CustomerProfile(
                customer_id=customer.id,
                lifecycle_stage="prospect",
            )
            db.add(profile)
            await db.commit()
            await db.refresh(customer)
            _log.info(
                "auth.customer_created",
                customer_id=customer.id,
                role=role,
            )
        elif customer.role != role and role == "admin":
            # Promote to admin if phone is in admin list
            customer.role = role
            await db.commit()
            await db.refresh(customer)

        return customer


async def _create_refresh_token(customer_id: str) -> tuple[str, str]:
    """Persist a refresh token row and return (jti, encoded_jwt)."""
    jti = str(uuid.uuid4())
    expires_at = datetime.now(timezone.utc) + timedelta(days=REFRESH_TTL_DAYS)
    async with AsyncSessionLocal() as db:
        rt = RefreshToken(
            jti=jti,
            customer_id=customer_id,
            expires_at=expires_at,
        )
        db.add(rt)
        await db.commit()
    token_str = encode_refresh_token(jti, customer_id)
    return jti, token_str


async def request_otp(phone: str) -> dict[str, Any]:
    return await _request_otp(phone)


async def verify_otp_and_issue_tokens(phone: str, code: str) -> dict[str, Any]:
    """Verify OTP; on success return access+refresh tokens and customer data."""
    # May raise ValueError — caller should convert to HTTP 401
    await _verify_otp(phone, code)

    customer = await _get_or_create_customer(phone)

    access_token = encode_access_token(customer.id, customer.role)
    _, refresh_token = await _create_refresh_token(customer.id)

    await audit.log(
        "auth.login",
        customer_id_hash=_customer_id_hash(customer.id),
        payload={"phone_last4": redact_phone(phone)},
    )

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "customer": {
            "id": customer.id,
            "name": customer.name,
            "phone_last4": redact_phone(phone),
            "role": customer.role,
            "city": customer.city,
        },
    }


async def refresh_tokens(refresh_token_str: str) -> dict[str, Any]:
    """Validate refresh token, rotate it, return new pair."""
    try:
        claims = decode_token(refresh_token_str)
    except Exception as exc:
        raise ValueError(f"Invalid refresh token: {exc}") from exc

    if claims.get("type") != "refresh":
        raise ValueError("Not a refresh token")

    jti: str = claims["jti"]
    customer_id: str = claims["sub"]
    now = datetime.now(timezone.utc)

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(RefreshToken).where(RefreshToken.jti == jti)
        )
        rt = result.scalar_one_or_none()
        if rt is None or rt.revoked_at is not None:
            raise ValueError("Refresh token revoked or not found")
        if rt.expires_at.replace(tzinfo=timezone.utc) < now:
            raise ValueError("Refresh token expired")

        # Revoke old token
        rt.revoked_at = now
        await db.flush()

        # Fetch customer
        cust_result = await db.execute(
            select(Customer).where(Customer.id == customer_id)
        )
        customer = cust_result.scalar_one_or_none()
        if customer is None:
            raise ValueError("Customer not found")

        await db.commit()

    access_token = encode_access_token(customer.id, customer.role)
    _, new_refresh = await _create_refresh_token(customer.id)

    return {
        "access_token": access_token,
        "refresh_token": new_refresh,
        "token_type": "bearer",
    }


async def logout(jti: str) -> None:
    """Revoke a refresh token by its jti."""
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.jti == jti)
            .values(revoked_at=now)
        )
        await db.commit()
