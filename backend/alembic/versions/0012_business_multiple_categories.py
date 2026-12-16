"""Allow businesses to be assigned multiple categories."""

from alembic import op
import sqlalchemy as sa

revision = "0012_business_categories"
down_revision = "0011_menu_category_vocabulary"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "business_category_links",
        sa.Column(
            "business_id",
            sa.Uuid(),
            sa.ForeignKey("businesses.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "category_id",
            sa.Uuid(),
            sa.ForeignKey("categories.id", ondelete="RESTRICT"),
            primary_key=True,
        ),
    )
    op.create_index(
        "ix_business_category_links_category_id",
        "business_category_links",
        ["category_id"],
    )
    op.execute(
        sa.text(
            "INSERT INTO business_category_links (business_id, category_id) "
            "SELECT id, category_id FROM businesses"
        )
    )


def downgrade() -> None:
    op.drop_index(
        "ix_business_category_links_category_id",
        table_name="business_category_links",
    )
    op.drop_table("business_category_links")
