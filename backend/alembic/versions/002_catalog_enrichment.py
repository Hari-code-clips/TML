"""Catalog enrichment — add tagline_long, colors, key_features, specs, gallery_image_urls.

Revision ID: 002
Revises: 001
Create Date: 2026-05-28
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "002"
down_revision: Union[str, None] = "001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add enrichment columns to model_catalog (idempotent via IF NOT EXISTS)."""
    op.execute(
        """
        ALTER TABLE model_catalog
            ADD COLUMN IF NOT EXISTS tagline_long TEXT,
            ADD COLUMN IF NOT EXISTS colors JSONB,
            ADD COLUMN IF NOT EXISTS key_features JSONB,
            ADD COLUMN IF NOT EXISTS specs JSONB,
            ADD COLUMN IF NOT EXISTS gallery_image_urls JSONB
        """
    )


def downgrade() -> None:
    """Remove enrichment columns from model_catalog."""
    op.drop_column("model_catalog", "gallery_image_urls")
    op.drop_column("model_catalog", "specs")
    op.drop_column("model_catalog", "key_features")
    op.drop_column("model_catalog", "colors")
    op.drop_column("model_catalog", "tagline_long")
