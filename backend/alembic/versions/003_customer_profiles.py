"""Customer profiles table — foundation for the closed-loop agentic system.

Revision ID: 003
Revises: 002
Create Date: 2026-05-28
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "003"
down_revision: Union[str, None] = "002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create customer_profiles table."""
    op.create_table(
        "customer_profiles",
        sa.Column("customer_id", sa.Text(), nullable=False),
        sa.Column(
            "lifecycle_stage",
            sa.Text(),
            nullable=False,
            server_default="prospect",
        ),
        sa.Column(
            "lifestyle",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column(
            "financial_profile",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column(
            "life_events",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column("loyalty_tier", sa.Text(), nullable=True),
        sa.Column(
            "referrals_made",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        sa.Column("referral_code", sa.Text(), unique=True, nullable=True),
        sa.Column("preferred_channel", sa.Text(), nullable=True),
        sa.Column("last_active_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column(
            "memory",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.PrimaryKeyConstraint("customer_id"),
    )
    op.create_index(
        "customer_profiles_lifecycle_idx",
        "customer_profiles",
        ["lifecycle_stage"],
    )
    op.create_index(
        "customer_profiles_loyalty_idx",
        "customer_profiles",
        ["loyalty_tier"],
    )


def downgrade() -> None:
    """Drop customer_profiles table."""
    op.drop_index("customer_profiles_loyalty_idx", table_name="customer_profiles")
    op.drop_index("customer_profiles_lifecycle_idx", table_name="customer_profiles")
    op.drop_table("customer_profiles")
