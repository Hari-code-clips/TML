"""Recalls table — Phase D.

Revision ID: 010
Revises: 009
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "010"
down_revision: Union[str, None] = "009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "recalls",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("model_id", sa.Text(), nullable=False),
        sa.Column("vin_range", sa.Text(), nullable=True),
        sa.Column("issue", sa.Text(), nullable=False),
        sa.Column("severity", sa.Text(), nullable=False),
        sa.Column("announced_on", sa.Date(), nullable=True),
        sa.Column("fix_window_days", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["model_id"], ["model_catalog.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("recalls_model_idx", "recalls", ["model_id"])
    op.create_index("recalls_severity_idx", "recalls", ["severity"])


def downgrade() -> None:
    op.drop_index("recalls_severity_idx", table_name="recalls")
    op.drop_index("recalls_model_idx", table_name="recalls")
    op.drop_table("recalls")
