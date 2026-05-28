"""FastAPI dependencies: get_current_customer, require_admin, require_owner_of."""

from __future__ import annotations

from typing import Annotated

import structlog
from fastapi import Depends, HTTPException, Header
from sqlalchemy import select

import jwt as pyjwt

from app.audit import logger as audit
from app.auth.jwt_tokens import decode_token
from app.db.models import Customer
from app.db.session import AsyncSessionLocal

_log = structlog.get_logger(__name__)


def _extract_bearer(authorization: str | None) -> str:
    """Parse 'Bearer <token>' header value."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    return authorization[7:]


async def get_current_customer(
    authorization: Annotated[str | None, Header()] = None,
) -> Customer:
    """Dependency: decode JWT and return the Customer ORM object.

    Raises HTTP 401 on missing/invalid/expired tokens.
    """
    token = _extract_bearer(authorization)
    try:
        claims = decode_token(token)
    except pyjwt.ExpiredSignatureError:
        await audit.log("auth.failed", payload={"reason": "expired_token"})
        raise HTTPException(status_code=401, detail="Token expired")
    except pyjwt.InvalidTokenError as exc:
        await audit.log("auth.failed", payload={"reason": str(exc)})
        raise HTTPException(status_code=401, detail="Invalid token")

    customer_id: str = claims.get("sub", "")
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Customer).where(Customer.id == customer_id))
        customer = result.scalar_one_or_none()

    if customer is None:
        raise HTTPException(status_code=401, detail="Customer not found")
    return customer


async def require_admin(
    current_customer: Annotated[Customer, Depends(get_current_customer)],
) -> Customer:
    """Dependency: require admin role; raises HTTP 403 otherwise."""
    if current_customer.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_customer


def require_owner_of(resource_customer_id: str):
    """Dependency factory: verify authenticated customer owns resource_customer_id.

    Usage in path operation:
        owner = Depends(require_owner_of(customer_id_from_path))
    """
    async def _dep(
        current_customer: Annotated[Customer, Depends(get_current_customer)],
    ) -> Customer:
        if current_customer.role == "admin":
            return current_customer
        if current_customer.id != resource_customer_id:
            raise HTTPException(status_code=403, detail="Access denied to this resource")
        return current_customer

    return _dep
