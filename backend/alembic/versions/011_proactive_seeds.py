"""Seed recall data — 3 plausible Tata Motors recall campaigns.

Revision ID: 011
Revises: 010
Create Date: 2026-05-29
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "011"
down_revision: Union[str, None] = "010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Insert 3 seed recalls. Uses INSERT ... ON CONFLICT DO NOTHING for idempotency."""
    op.execute(
        sa.text("""
        INSERT INTO recalls (id, model_id, vin_range, issue, severity, announced_on, fix_window_days)
        VALUES
          (
            '550e8400-e29b-41d4-a716-446655440001',
            'nexon_ev',
            'MAT4461,MAT4462,MAT4463',
            'Battery management system (BMS) firmware may cause false low-charge warning under certain ambient temperatures. Software update required.',
            'service',
            '2026-03-15',
            90
          ),
          (
            '550e8400-e29b-41d4-a716-446655440002',
            'harrier_ice',
            'MAT8460,MAT8461',
            'Rear seat belt buckle may disengage under severe impact loads. Replacement of buckle assembly required.',
            'safety',
            '2026-01-10',
            60
          ),
          (
            '550e8400-e29b-41d4-a716-446655440003',
            'punch_ev',
            'MAT5561,MAT5562',
            'Cabin air filter may require earlier-than-scheduled replacement in high-pollution zones. No safety risk.',
            'service',
            '2026-04-22',
            180
          )
        ON CONFLICT (id) DO NOTHING;
        """)
    )


def downgrade() -> None:
    op.execute(
        sa.text("""
        DELETE FROM recalls
        WHERE id IN (
            '550e8400-e29b-41d4-a716-446655440001',
            '550e8400-e29b-41d4-a716-446655440002',
            '550e8400-e29b-41d4-a716-446655440003'
        );
        """)
    )
