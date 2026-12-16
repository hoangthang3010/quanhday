"""Add delivery options and permanent closure reports."""

from alembic import op
import sqlalchemy as sa

revision = "0006_business_delivery_closed"
down_revision = "0005_menu_categories"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("businesses", sa.Column("delivery_available", sa.Boolean(), nullable=True))
    op.add_column("businesses", sa.Column("delivery_fee", sa.Integer(), nullable=True))
    op.add_column(
        "businesses",
        sa.Column(
            "permanently_closed",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.create_check_constraint(
        "ck_businesses_delivery_fee",
        "businesses",
        "delivery_fee IS NULL OR (delivery_available IS TRUE AND delivery_fee >= 0)",
    )
    op.drop_constraint("ck_business_suggestions_kind", "business_suggestions", type_="check")
    op.create_check_constraint(
        "ck_business_suggestions_kind",
        "business_suggestions",
        "kind IN ('new_business', 'edit_business', 'closed_business')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_business_suggestions_kind", "business_suggestions", type_="check")
    op.create_check_constraint(
        "ck_business_suggestions_kind",
        "business_suggestions",
        "kind IN ('new_business', 'edit_business')",
    )
    op.drop_constraint("ck_businesses_delivery_fee", "businesses", type_="check")
    op.drop_column("businesses", "permanently_closed")
    op.drop_column("businesses", "delivery_fee")
    op.drop_column("businesses", "delivery_available")
