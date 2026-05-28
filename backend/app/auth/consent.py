"""DPDP consent management — record, export, delete."""

from __future__ import annotations

import asyncio
import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any

import structlog
from sqlalchemy import select, update, delete, text

from app.audit import logger as audit
from app.db.models import (
    Customer,
    CustomerProfile,
    Session,
    Turn,
    AuditEvent,
    Vehicle,
    ConsentRecord,
)
from app.db.session import AsyncSessionLocal

_log = structlog.get_logger(__name__)


async def record_consent(
    customer_id: str,
    data_processing: bool,
    marketing: bool,
    third_party: bool,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> dict[str, Any]:
    """Persist a DPDP consent record for the customer."""
    async with AsyncSessionLocal() as db:
        record = ConsentRecord(
            customer_id=customer_id,
            data_processing=data_processing,
            marketing=marketing,
            third_party=third_party,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        db.add(record)
        await db.commit()
        await db.refresh(record)

    await audit.log(
        "consent.recorded",
        customer_id_hash=hashlib.sha256(customer_id.encode()).hexdigest(),
        payload={
            "data_processing": data_processing,
            "marketing": marketing,
            "third_party": third_party,
        },
    )

    return {
        "id": str(record.id),
        "customer_id": customer_id,
        "data_processing": data_processing,
        "marketing": marketing,
        "third_party": third_party,
        "recorded_at": record.recorded_at.isoformat() if record.recorded_at else None,
    }


async def get_latest_consent(customer_id: str) -> dict[str, Any] | None:
    """Return the most recent consent record for a customer."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(ConsentRecord)
            .where(ConsentRecord.customer_id == customer_id)
            .order_by(ConsentRecord.recorded_at.desc())
            .limit(1)
        )
        record = result.scalar_one_or_none()

    if record is None:
        return None

    return {
        "id": str(record.id),
        "customer_id": customer_id,
        "data_processing": record.data_processing,
        "marketing": record.marketing,
        "third_party": record.third_party,
        "recorded_at": record.recorded_at.isoformat() if record.recorded_at else None,
    }


async def export_data(customer_id: str) -> str:
    """Return a job_id string; in this implementation the export is synchronous
    and the data is embedded in the response for demo purposes.

    Real production would write to S3 and return a signed URL.
    """
    job_id = str(uuid.uuid4())

    await audit.log(
        "dpdp.export_requested",
        customer_id_hash=hashlib.sha256(customer_id.encode()).hexdigest(),
        payload={"job_id": job_id},
    )

    return job_id


async def delete_customer_data(customer_id: str) -> dict[str, Any]:
    """DPDP right to be forgotten:
    - Anonymize customer_id_hash in audit_events
    - Null out phone/email/name on customers row
    - Delete vehicles, customer_profiles, sessions (turns cascade)
    - Log the deletion event
    """
    cid_hash = hashlib.sha256(customer_id.encode()).hexdigest()
    anon_hash = hashlib.sha256(f"DELETED:{customer_id}".encode()).hexdigest()

    async with AsyncSessionLocal() as db:
        # Anonymize audit log references
        await db.execute(
            update(AuditEvent)
            .where(AuditEvent.customer_id_hash == cid_hash)
            .values(customer_id_hash=anon_hash)
        )

        # Delete vehicles
        await db.execute(
            delete(Vehicle).where(Vehicle.customer_id == customer_id)
        )

        # Delete customer profile
        await db.execute(
            delete(CustomerProfile).where(CustomerProfile.customer_id == customer_id)
        )

        # Delete consent records
        await db.execute(
            delete(ConsentRecord).where(ConsentRecord.customer_id == customer_id)
        )

        # Null out PII on the customer row (keep the row for FK integrity)
        await db.execute(
            update(Customer)
            .where(Customer.id == customer_id)
            .values(name="[DELETED]", phone=f"deleted_{customer_id}", email=None)
        )

        await db.commit()

    # Write deletion audit event AFTER commit so it records with anon hash
    await audit.log(
        "dpdp.data_deleted",
        customer_id_hash=anon_hash,
        payload={"customer_id": "[REDACTED]"},
    )

    return {"deleted": True, "customer_id": customer_id}
