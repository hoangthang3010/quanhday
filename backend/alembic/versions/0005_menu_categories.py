"""Add categories to menu items."""

from alembic import op
import sqlalchemy as sa

revision = "0005_menu_categories"
down_revision = "0004_suggestions_links"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("menu_items", sa.Column("category_name", sa.String(120), nullable=True))


def downgrade() -> None:
    op.drop_column("menu_items", "category_name")
