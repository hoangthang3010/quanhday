"""Track businesses modified by admins to protect them from seed updates."""

from alembic import op
import sqlalchemy as sa

revision = "0015_admin_modified_businesses"
down_revision = "0014_public_device_abuse"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "businesses",
        sa.Column(
            "admin_modified",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("businesses", "admin_modified")
