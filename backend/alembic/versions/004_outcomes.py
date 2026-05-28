"""Outcomes table — captures every measurable agent action result.

Revision ID: 004
Revises: 003
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "004"
down_revision: Union[str, None] = "003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create outcomes table."""
    op.create_table(
        "outcomes",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False, start=1), nullable=False),
        sa.Column("customer_id", sa.Text(), nullable=True),
        sa.Column("session_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("turn_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("agent", sa.Text(), nullable=False),
        sa.Column("intent", sa.Text(), nullable=False),
        sa.Column("action", sa.Text(), nullable=False),
        sa.Column(
            "outcome_type",
            sa.Text(),
            nullable=False,
            comment="conversion|nps|satisfaction|resolved|gated_confirmed|gated_cancelled",
        ),
        sa.Column("outcome_value", sa.Numeric(), nullable=True),
        sa.Column(
            "captured_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.Column(
            "meta",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("outcomes_customer_idx", "outcomes", ["customer_id"])
    op.create_index("outcomes_agent_idx", "outcomes", ["agent"])
    op.create_index(
        "outcomes_captured_idx",
        "outcomes",
        [sa.text("captured_at DESC")],
    )


def downgrade() -> None:
    """Drop outcomes table."""
    op.drop_index("outcomes_captured_idx", table_name="outcomes")
    op.drop_index("outcomes_agent_idx", table_name="outcomes")
    op.drop_index("outcomes_customer_idx", table_name="outcomes")
    op.drop_table("outcomes")
