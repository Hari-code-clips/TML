"""SQLAlchemy 2.0 ORM models matching ARCHITECTURE.md §7 + Phase C + Phase F additions."""

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import BigInteger, Boolean, ForeignKey, Identity, Index, Integer, Numeric, TIMESTAMP, Text, UniqueConstraint
from sqlalchemy import text as sa_text
from sqlalchemy.dialects.postgresql import INET, JSONB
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
    # Phase F: role column ('customer' | 'admin')
    role: Mapped[str] = mapped_column(Text, nullable=False, server_default="customer")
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
    # Phase F — hash chain for tamper detection
    prev_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    event_hash: Mapped[str | None] = mapped_column(Text, nullable=True)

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


# ---------------------------------------------------------------------------
# Phase C — Closed-loop models
# ---------------------------------------------------------------------------


class Outcome(Base):
    """One measurable outcome per agent action. Immutable once written."""

    __tablename__ = "outcomes"

    id: Mapped[int] = mapped_column(
        BigInteger,
        Identity(always=False, start=1, increment=1),
        primary_key=True,
        autoincrement=True,
    )
    customer_id: Mapped[str | None] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=True
    )
    session_id: Mapped[str | None] = mapped_column(
        PG_UUID(as_uuid=False), nullable=True
    )
    turn_id: Mapped[str | None] = mapped_column(
        PG_UUID(as_uuid=False), nullable=True
    )
    agent: Mapped[str] = mapped_column(Text, nullable=False)
    intent: Mapped[str] = mapped_column(Text, nullable=False)
    action: Mapped[str] = mapped_column(Text, nullable=False)
    # conversion|nps|satisfaction|resolved|gated_confirmed|gated_cancelled
    outcome_type: Mapped[str] = mapped_column(Text, nullable=False)
    outcome_value: Mapped[Decimal | None] = mapped_column(Numeric, nullable=True)
    captured_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
    meta: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    __table_args__ = (
        Index("outcomes_customer_idx", "customer_id"),
        Index("outcomes_agent_idx", "agent"),
        Index("outcomes_captured_idx", "captured_at"),
    )


class ProactiveTrigger(Base):
    """Proposed autonomous agent action awaiting operator approval."""

    __tablename__ = "proactive_triggers"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    agent: Mapped[str] = mapped_column(Text, nullable=False)
    customer_id: Mapped[str | None] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=True
    )
    trigger_reason: Mapped[str] = mapped_column(Text, nullable=False)
    proposed_action: Mapped[dict] = mapped_column(JSONB, nullable=False)
    # proposed|approved|sent|cancelled
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="proposed")
    # whatsapp|email|sms|in_app
    channel: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
    actioned_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    actioned_by: Mapped[str | None] = mapped_column(Text, nullable=True)

    __table_args__ = (
        Index("proactive_status_idx", "status", "created_at"),
    )


class Anomaly(Base):
    """Supervisor watcher finding. Persists until operator dismisses."""

    __tablename__ = "anomalies"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    metric: Mapped[str] = mapped_column(Text, nullable=False)
    # HIGH|MEDIUM|LOW
    severity: Mapped[str] = mapped_column(Text, nullable=False)
    value: Mapped[Decimal | None] = mapped_column(Numeric, nullable=True)
    threshold: Mapped[Decimal | None] = mapped_column(Numeric, nullable=True)
    affected_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    affected_tool: Mapped[str | None] = mapped_column(Text, nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    # open|dismissed|resolved
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="open")
    detected_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
    dismissed_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    dismissed_by: Mapped[str | None] = mapped_column(Text, nullable=True)

    __table_args__ = (
        Index("anomalies_status_idx", "status", "detected_at"),
    )


class RoutingWeight(Base):
    """Policy tuner output — weight for a (intent, agent) routing pair."""

    __tablename__ = "routing_weights"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    intent: Mapped[str] = mapped_column(Text, nullable=False)
    agent: Mapped[str] = mapped_column(Text, nullable=False)
    weight: Mapped[Decimal] = mapped_column(Numeric, nullable=False, server_default="1.0")
    # policy_tuner|manual
    updated_by: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("intent", "agent", name="routing_weights_intent_agent_uq"),
        Index("routing_weights_intent_idx", "intent"),
    )


# ---------------------------------------------------------------------------
# Phase D — referrals, loyalty_events, recalls
# ---------------------------------------------------------------------------


class Referral(Base):
    """Tracks customer referrals."""

    __tablename__ = "referrals"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    referrer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=False
    )
    referred_phone: Mapped[str | None] = mapped_column(Text, nullable=True)
    # populated when referred customer converts
    referred_id: Mapped[str | None] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=True
    )
    # pending|registered|test_drove|purchased|expired
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="pending")
    reward_value_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )

    referrer: Mapped["Customer"] = relationship("Customer", foreign_keys=[referrer_id])

    __table_args__ = (
        Index("referrals_referrer_idx", "referrer_id"),
        Index("referrals_status_idx", "status"),
    )


class LoyaltyEvent(Base):
    """Individual loyalty point events per customer."""

    __tablename__ = "loyalty_events"

    id: Mapped[int] = mapped_column(
        BigInteger,
        Identity(always=False, start=1, increment=1),
        primary_key=True,
        autoincrement=True,
    )
    customer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=False
    )
    # purchase|amc_renew|referral|nps_promoter
    event_type: Mapped[str] = mapped_column(Text, nullable=False)
    points_delta: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )

    customer: Mapped["Customer"] = relationship("Customer")

    __table_args__ = (
        Index("loyalty_events_customer_idx", "customer_id"),
        Index("loyalty_events_created_idx", "created_at"),
    )


class Recall(Base):
    """Tata Motors safety recall registry."""

    __tablename__ = "recalls"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    model_id: Mapped[str] = mapped_column(
        Text, ForeignKey("model_catalog.id"), nullable=False
    )
    # Comma-separated VIN prefixes, e.g. "MAT4461,MAT4462"
    vin_range: Mapped[str | None] = mapped_column(Text, nullable=True)
    issue: Mapped[str] = mapped_column(Text, nullable=False)
    # critical|safety|service
    severity: Mapped[str] = mapped_column(Text, nullable=False)
    announced_on: Mapped[date | None] = mapped_column(nullable=True)
    fix_window_days: Mapped[int | None] = mapped_column(Integer, nullable=True)

    __table_args__ = (
        Index("recalls_model_idx", "model_id"),
        Index("recalls_severity_idx", "severity"),
    )


# ---------------------------------------------------------------------------
# Phase F — Auth tables
# ---------------------------------------------------------------------------


class OtpCode(Base):
    """Short-lived OTP codes. Phone and code stored as SHA-256 hashes."""

    __tablename__ = "otp_codes"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    phone_hash: Mapped[str] = mapped_column(Text, nullable=False)
    code_hash: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("otp_codes_phone_idx", "phone_hash", "expires_at"),
    )


class RefreshToken(Base):
    """Refresh token registry — enables revocation and rotation."""

    __tablename__ = "refresh_tokens"

    jti: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False), primary_key=True
    )
    customer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("refresh_tokens_customer_idx", "customer_id"),
    )


# ---------------------------------------------------------------------------
# Phase I — Tata Concierge Plus
# ---------------------------------------------------------------------------


class ConciergePlusSubscription(Base):
    """Concierge Plus membership subscription — silver | gold | platinum."""

    __tablename__ = "concierge_plus_subscriptions"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    customer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=False
    )
    # silver | gold | platinum
    tier: Mapped[str] = mapped_column(Text, nullable=False)
    # active | paused | cancelled | expired
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="active")
    started_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), nullable=False)
    paused_until: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    amount_paid_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    cancellation_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )

    customer: Mapped["Customer"] = relationship("Customer")
    benefit_usages: Mapped[list["ConciergePlusBenefitUsage"]] = relationship(
        "ConciergePlusBenefitUsage", back_populates="subscription"
    )

    __table_args__ = (
        Index("cps_customer_status_idx", "customer_id", "status"),
    )


class ConciergePlusBenefitUsage(Base):
    """Individual Concierge Plus benefit redemption events."""

    __tablename__ = "concierge_plus_benefit_usage"

    id: Mapped[int] = mapped_column(
        BigInteger,
        Identity(always=False, start=1, increment=1),
        primary_key=True,
        autoincrement=True,
    )
    subscription_id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        ForeignKey("concierge_plus_subscriptions.id"),
        nullable=False,
    )
    # rsa_dispatch | loaner_day | chauffeur_trip | service_discount | launch_preview
    benefit_type: Mapped[str] = mapped_column(Text, nullable=False)
    used_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
    ref_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    meta: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    subscription: Mapped["ConciergePlusSubscription"] = relationship(
        "ConciergePlusSubscription", back_populates="benefit_usages"
    )

    __table_args__ = (
        Index("cps_usage_sub_idx", "subscription_id", "used_at"),
    )


class ConsentRecord(Base):
    """DPDP consent records — one row per consent action."""

    __tablename__ = "consent_records"

    id: Mapped[str] = mapped_column(
        PG_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa_text("gen_random_uuid()"),
    )
    customer_id: Mapped[str] = mapped_column(
        Text, ForeignKey("customers.id"), nullable=False
    )
    data_processing: Mapped[bool] = mapped_column(Boolean, nullable=False)
    marketing: Mapped[bool] = mapped_column(Boolean, nullable=False)
    third_party: Mapped[bool] = mapped_column(Boolean, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), server_default=func.now(), nullable=False
    )
    ip_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
