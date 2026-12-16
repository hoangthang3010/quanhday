"""Add business price range fields."""

from alembic import op
import sqlalchemy as sa

revision = "0009_business_price_range"
down_revision = "0008_delivery_information"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("businesses", sa.Column("price_min", sa.Integer(), nullable=True))
    op.add_column("businesses", sa.Column("price_max", sa.Integer(), nullable=True))
    op.create_check_constraint(
        "ck_businesses_price_min_nonnegative",
        "businesses",
        "price_min IS NULL OR price_min >= 0",
    )
    op.create_check_constraint(
        "ck_businesses_price_max_nonnegative",
        "businesses",
        "price_max IS NULL OR price_max >= 0",
    )
    op.create_check_constraint(
        "ck_businesses_price_range",
        "businesses",
        "price_min IS NULL OR price_max IS NULL OR price_min <= price_max",
    )


def downgrade() -> None:
    op.drop_constraint("ck_businesses_price_range", "businesses", type_="check")
    op.drop_constraint("ck_businesses_price_max_nonnegative", "businesses", type_="check")
    op.drop_constraint("ck_businesses_price_min_nonnegative", "businesses", type_="check")
    op.drop_column("businesses", "price_max")
    op.drop_column("businesses", "price_min")
