"""Referrals table — Phase D.

Revision ID: 008
Revises: 007
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "008"
down_revision: Union[str, None] = "007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "referrals",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("referrer_id", sa.Text(), nullable=False),
        sa.Column("referred_phone", sa.Text(), nullable=True),
        sa.Column("referred_id", sa.Text(), nullable=True),
        sa.Column("status", sa.Text(), nullable=False, server_default="pending"),
        sa.Column("reward_value_inr", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["referrer_id"], ["customers.id"]),
        sa.ForeignKeyConstraint(["referred_id"], ["customers.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("referrals_referrer_idx", "referrals", ["referrer_id"])
    op.create_index("referrals_status_idx", "referrals", ["status"])


def downgrade() -> None:
    op.drop_index("referrals_status_idx", table_name="referrals")
    op.drop_index("referrals_referrer_idx", table_name="referrals")
    op.drop_table("referrals")
