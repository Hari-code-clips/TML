"""Phase I — Tata Concierge Plus subscription tables.

Revision ID: 015
Revises: 014
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "015"
down_revision: Union[str, None] = "014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "concierge_plus_subscriptions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("customer_id", sa.Text(), nullable=False),
        sa.Column("tier", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default="active"),
        sa.Column(
            "started_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("NOW()"),
        ),
        sa.Column("expires_at", sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column("paused_until", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("amount_paid_inr", sa.Integer(), nullable=False),
        sa.Column("cancellation_reason", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("NOW()"),
        ),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "cps_customer_status_idx",
        "concierge_plus_subscriptions",
        ["customer_id", "status"],
    )

    op.create_table(
        "concierge_plus_benefit_usage",
        sa.Column(
            "id",
            sa.BigInteger(),
            sa.Identity(always=False, start=1, increment=1),
            nullable=False,
        ),
        sa.Column("subscription_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("benefit_type", sa.Text(), nullable=False),
        sa.Column(
            "used_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("NOW()"),
        ),
        sa.Column("ref_id", sa.Text(), nullable=True),
        sa.Column("meta", postgresql.JSONB(), nullable=True),
        sa.ForeignKeyConstraint(
            ["subscription_id"], ["concierge_plus_subscriptions.id"]
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "cps_usage_sub_idx",
        "concierge_plus_benefit_usage",
        ["subscription_id", sa.text("used_at DESC")],
    )


def downgrade() -> None:
    op.drop_index("cps_usage_sub_idx", table_name="concierge_plus_benefit_usage")
    op.drop_table("concierge_plus_benefit_usage")
    op.drop_index("cps_customer_status_idx", table_name="concierge_plus_subscriptions")
    op.drop_table("concierge_plus_subscriptions")
