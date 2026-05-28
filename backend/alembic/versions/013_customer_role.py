"""Phase F — Add role column to customers table.

Revision ID: 013
Revises: 012
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "013"
down_revision: Union[str, None] = "012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "customers",
        sa.Column("role", sa.Text(), nullable=False, server_default="customer"),
    )


def downgrade() -> None:
    op.drop_column("customers", "role")
