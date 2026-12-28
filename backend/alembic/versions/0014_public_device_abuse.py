"""Track repeat rate-limit violations by browser cookie."""

from alembic import op
import sqlalchemy as sa

revision = "0014_public_device_abuse"
down_revision = "0013_quality_complaints"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "public_device_abuse",
        sa.Column("device_hash", sa.String(length=64), nullable=False),
        sa.Column("violations", sa.Integer(), server_default="1", nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_violation_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("blocked_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("device_hash"),
    )


def downgrade() -> None:
    op.drop_table("public_device_abuse")
