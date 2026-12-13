"""Add business service modes."""

from alembic import op
import sqlalchemy as sa

revision = "0003_business_service_modes"
down_revision = "0002_refresh_tokens"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "businesses",
        sa.Column(
            "service_modes",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'[]'"),
        ),
    )


def downgrade() -> None:
    op.drop_column("businesses", "service_modes")
