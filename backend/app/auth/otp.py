"""OTP issue and verify — stores hashed codes in otp_codes table.

In dev (PROVIDER_USE_MOCKS=true), the fixed dev_code "123456" is always valid
for any phone number, bypassing the hash check.  In prod, no dev_code is
returned and the OTP must come from the TataSMS adapter.
"""

from __future__ import annotations

import hashlib
import random
import string
from datetime import datetime, timedelta, timezone
from typing import Any

import structlog
from sqlalchemy import select, update, and_

from app.db.session import AsyncSessionLocal
from app.db.models import OtpCode
from app.config import settings
from app.utils.redact import redact_phone

_log = structlog.get_logger(__name__)

OTP_TTL_MINUTES: int = 5
OTP_MAX_ATTEMPTS: int = 5
DEV_CODE: str = "123456"


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def _generate_code() -> str:
    return "".join(random.choices(string.digits, k=6))


async def request_otp(phone: str) -> dict[str, Any]:
    """Issue a new OTP for the given phone number.

    Returns {"sent": True} always, plus "dev_code" when mocks are enabled.
    """
    phone_hash = _sha256(phone)
    code = _generate_code()
    code_hash = _sha256(code)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MINUTES)

    async with AsyncSessionLocal() as db:
        otp = OtpCode(
            phone_hash=phone_hash,
            code_hash=code_hash,
            expires_at=expires_at,
        )
        db.add(otp)
        await db.commit()

    _log.info("otp.issued", phone_last4=redact_phone(phone))

    result: dict[str, Any] = {"sent": True}
    if settings.provider_use_mocks:
        result["dev_code"] = DEV_CODE
    return result


async def verify_otp(phone: str, code: str) -> bool:
    """Verify OTP code for the given phone number.

    Returns True on success; raises ValueError with descriptive message on
    failure (expired, wrong code, max attempts).  Consumes the token on
    success.
    """
    phone_hash = _sha256(phone)
    now = datetime.now(timezone.utc)

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(OtpCode)
            .where(
                and_(
                    OtpCode.phone_hash == phone_hash,
                    OtpCode.expires_at > now,
                    OtpCode.consumed_at.is_(None),
                )
            )
            .order_by(OtpCode.created_at.desc())
            .limit(1)
        )
        otp = result.scalar_one_or_none()

        if otp is None:
            _log.warning("otp.no_valid_token", phone_last4=redact_phone(phone))
            raise ValueError("No valid OTP found or OTP expired")

        # Increment attempt counter
        otp.attempts = (otp.attempts or 0) + 1
        await db.flush()

        if otp.attempts > OTP_MAX_ATTEMPTS:
            await db.commit()
            raise ValueError("Maximum OTP attempts exceeded")

        # Dev mode: accept the fixed dev code OR a properly hashed real code
        code_hash = _sha256(code)
        is_valid = False
        if settings.provider_use_mocks and code == DEV_CODE:
            is_valid = True
        elif code_hash == otp.code_hash:
            is_valid = True

        if not is_valid:
            await db.commit()
            raise ValueError("Invalid OTP code")

        # Consume the token
        otp.consumed_at = now
        await db.commit()

    _log.info("otp.verified", phone_last4=redact_phone(phone))
    return True
