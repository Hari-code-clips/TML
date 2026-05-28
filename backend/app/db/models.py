"""SQLAlchemy 2.0 ORM models matching ARCHITECTURE.md §7."""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import BigInteger, ForeignKey, Identity, Index, Integer, Numeric, TIMESTAMP, Text
from sqlalchemy import text as sa_text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.sql import func


class Base(DeclarativeBase):
    """Shared declarative base for all ORM models."""


class Customer(Base):
    """A Tata Motors customer or prospect."""

    __tablename__ = "customers"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    phone: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    email: Mapped[str | None] = mapped_column(Text, nullable=True)
    city: Mapped[str | None] = mapped_column(Text, nullable=True)
    entity: Mapped[str] = mapped_column(Text, nullable=False, server_default="PROSPECT")
    language: Mapped[str] = mapped_column(Text, server_default="en-IN")
    created_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )

    vehicles: Mapped[list["Vehicle"]] = relationship("Vehicle", back_populates="customer")
    sessions: Mapped[list["Session"]] = relationship("Session", back_populates="customer")
    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="customer")


class Vehicle(Base):
    """A Tata vehicle owned by a customer."""

    __tablename__ = "vehicles"

    vin: Mapped[str] = mapped_column(Text, primary_key=True)
    customer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=False
    )
    model_id: Mapped[str] = mapped_column(Text, nullable=False)
    variant: Mapped[str | None] = mapped_column(Text, nullable=True)
    battery_kwh: Mapped[Decimal | None] = mapped_column(Numeric, nullable=True)
    purchase_date: Mapped[date | None] = mapped_column(nullable=True)
    warranty_until: Mapped[date | None] = mapped_column(nullable=True)
    raw: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    customer: Mapped["Customer"] = relationship("Customer", back_populates="vehicles")


class ModelCatalog(Base):
    """A Tata Motors vehicle model from the product catalog."""

    __tablename__ = "model_catalog"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    display_name: Mapped[str] = mapped_column(Text, nullable=False)
    tagline: Mapped[str | None] = mapped_column(Text, nullable=True)
    tagline_long: Mapped[str | None] = mapped_column(Text, nullable=True)
    body_style: Mapped[str | None] = mapped_column(Text, nullable=True)
    segment: Mapped[str | None] = mapped_column(Text, nullable=True)
    powertrain: Mapped[str | None] = mapped_column(Text, nullable=True)
    starting_price_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    hero_image_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    nav_image_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    details_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    book_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    battery_kwh_options: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    claimed_range_km: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    variants: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    colors: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    key_features: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    specs: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    gallery_image_urls: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    raw: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )


class Session(Base):
    """A continuous browser-tab session."""

    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    customer_id: Mapped[str | None] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=True
    )
    started_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )
    ended_at: Mapped[datetime | None] = mapped_column(nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    locale: Mapped[str] = mapped_column(Text, server_default="en-IN")

    customer: Mapped["Customer | None"] = relationship("Customer", back_populates="sessions")
    turns: Mapped[list["Turn"]] = relationship("Turn", back_populates="session")


class Turn(Base):
    """A single conversational turn within a session."""

    __tablename__ = "turns"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    session_id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False), ForeignKey("sessions.id"), nullable=False
    )
    role: Mapped[str] = mapped_column(Text, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    visual_payload: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    provider_used: Mapped[str | None] = mapped_column(Text, nullable=True)
    latency_ms: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )

    session: Mapped["Session"] = relationship("Session", back_populates="turns")


class AuditEvent(Base):
    """Append-only audit log for every state transition and tool call."""

    __tablename__ = "audit_events"

    id: Mapped[int] = mapped_column(
        BigInteger,
        Identity(always=False, start=1, increment=1),
        primary_key=True,
        autoincrement=True,
    )
    session_id: Mapped[str | None] = mapped_column(
        PG_UUID(as_uuid=False), nullable=True
    )
    turn_id: Mapped[str | None] = mapped_column(
        PG_UUID(as_uuid=False), nullable=True
    )
    event_type: Mapped[str] = mapped_column(Text, nullable=False)
    agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    tool: Mapped[str | None] = mapped_column(Text, nullable=True)
    reversibility: Mapped[str | None] = mapped_column(Text, nullable=True)
    payload: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    customer_id_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("audit_events_session_idx", "session_id"),
        Index("audit_events_created_idx", "created_at"),
    )


class Booking(Base):
    """A test drive, service slot, reservation, RSA, or charger booking."""

    __tablename__ = "bookings"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    customer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=False
    )
    type: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    reversible_until: Mapped[datetime | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )

    customer: Mapped["Customer"] = relationship("Customer", back_populates="bookings")


class CustomerProfile(Base):
    """Extended profile for the closed-loop agentic system. One row per customer."""

    __tablename__ = "customer_profiles"

    customer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), primary_key=True
    )
    lifecycle_stage: Mapped[str] = mapped_column(
        Text, nullable=False, server_default="prospect"
    )
    lifestyle: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    financial_profile: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    life_events: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    loyalty_tier: Mapped[str | None] = mapped_column(Text, nullable=True)
    referrals_made: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    referral_code: Mapped[str | None] = mapped_column(Text, unique=True, nullable=True)
    preferred_channel: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_active_at: Mapped[datetime | None] = mapped_column(
        TIMESTAMP(timezone=True), nullable=True
    )
    memory: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )

    customer: Mapped["Customer"] = relationship("Customer")


class GatedToken(Base):
    """Short-lived confirmation token for gated (irreversible) tool calls."""

    __tablename__ = "gated_tokens"

    token: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    tool_name: Mapped[str] = mapped_column(Text, nullable=False)
    args_hash: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
