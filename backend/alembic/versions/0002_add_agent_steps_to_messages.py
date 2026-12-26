"""Add use_agent and agent_steps columns to messages table.

Revision ID: 0002_add_agent_steps_to_messages
Revises: 0001_initial_schema
Create Date: 2026-12-26 19:15:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_add_agent_steps_to_messages"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    json_type = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")
    op.add_column(
        "messages",
        sa.Column("use_agent", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "messages",
        sa.Column("agent_steps", json_type, nullable=False, server_default=sa.text("'[]'")),
    )


def downgrade() -> None:
    op.drop_column("messages", "agent_steps")
    op.drop_column("messages", "use_agent")
