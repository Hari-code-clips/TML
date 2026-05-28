"""Routing weights table — policy tuner output for intent→agent selection.

Revision ID: 007
Revises: 006
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "007"
down_revision: Union[str, None] = "006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create routing_weights table with initial weights at 1.0."""
    op.create_table(
        "routing_weights",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("intent", sa.Text(), nullable=False),
        sa.Column("agent", sa.Text(), nullable=False),
        sa.Column(
            "weight",
            sa.Numeric(),
            nullable=False,
            server_default="1.0",
        ),
        sa.Column(
            "updated_by",
            sa.Text(),
            nullable=True,
            comment="policy_tuner|manual",
        ),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("intent", "agent", name="routing_weights_intent_agent_uq"),
    )
    op.create_index("routing_weights_intent_idx", "routing_weights", ["intent"])


def downgrade() -> None:
    """Drop routing_weights table."""
    op.drop_index("routing_weights_intent_idx", table_name="routing_weights")
    op.drop_table("routing_weights")
