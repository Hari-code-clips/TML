"""Proactive triggers table — autonomous agent proposed actions queue.

Revision ID: 005
Revises: 004
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "005"
down_revision: Union[str, None] = "004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create proactive_triggers table."""
    op.create_table(
        "proactive_triggers",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("agent", sa.Text(), nullable=False),
        sa.Column("customer_id", sa.Text(), nullable=True),
        sa.Column("trigger_reason", sa.Text(), nullable=False),
        sa.Column(
            "proposed_action",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.Text(),
            nullable=False,
            server_default="proposed",
            comment="proposed|approved|sent|cancelled",
        ),
        sa.Column("channel", sa.Text(), nullable=True, comment="whatsapp|email|sms|in_app"),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
        ),
        sa.Column("actioned_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("actioned_by", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "proactive_status_idx",
        "proactive_triggers",
        [sa.text("status"), sa.text("created_at DESC")],
    )


def downgrade() -> None:
    """Drop proactive_triggers table."""
    op.drop_index("proactive_status_idx", table_name="proactive_triggers")
    op.drop_table("proactive_triggers")
