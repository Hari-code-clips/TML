"""Phase F — Add hash chain columns to audit_events.

Revision ID: 014
Revises: 013
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "014"
down_revision: Union[str, None] = "013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("audit_events", sa.Column("prev_hash", sa.Text(), nullable=True))
    op.add_column("audit_events", sa.Column("event_hash", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("audit_events", "event_hash")
    op.drop_column("audit_events", "prev_hash")
