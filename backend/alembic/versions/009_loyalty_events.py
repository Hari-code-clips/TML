"""Loyalty events table — Phase D.

Revision ID: 009
Revises: 008
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "009"
down_revision: Union[str, None] = "008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "loyalty_events",
        sa.Column(
            "id",
            sa.BigInteger(),
            sa.Identity(always=False, start=1, increment=1),
            nullable=False,
        ),
        sa.Column("customer_id", sa.Text(), nullable=False),
        sa.Column("event_type", sa.Text(), nullable=False),
        sa.Column("points_delta", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("loyalty_events_customer_idx", "loyalty_events", ["customer_id"])
    op.create_index("loyalty_events_created_idx", "loyalty_events", ["created_at"])


def downgrade() -> None:
    op.drop_index("loyalty_events_created_idx", table_name="loyalty_events")
    op.drop_index("loyalty_events_customer_idx", table_name="loyalty_events")
    op.drop_table("loyalty_events")
