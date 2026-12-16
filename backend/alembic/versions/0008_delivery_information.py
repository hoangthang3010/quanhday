"""Use free-form delivery information instead of a numeric fee."""

from alembic import op
import sqlalchemy as sa

revision = "0008_delivery_information"
down_revision = "0007_ocr_vocabulary"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("businesses", sa.Column("delivery_info", sa.String(length=500), nullable=True))
    op.execute(
        "UPDATE businesses SET delivery_info = delivery_fee::text || 'đ' "
        "WHERE delivery_fee IS NOT NULL"
    )
    op.drop_constraint("ck_businesses_delivery_fee", "businesses", type_="check")
    op.drop_column("businesses", "delivery_fee")


def downgrade() -> None:
    op.add_column("businesses", sa.Column("delivery_fee", sa.Integer(), nullable=True))
    op.execute(
        "UPDATE businesses SET delivery_fee = "
        "NULLIF(regexp_replace(delivery_info, '[^0-9]', '', 'g'), '')::integer "
        "WHERE delivery_info IS NOT NULL "
        "AND regexp_replace(delivery_info, '[^0-9]', '', 'g') ~ '^[0-9]+$'"
    )
    op.create_check_constraint(
        "ck_businesses_delivery_fee",
        "businesses",
        "delivery_fee IS NULL OR (delivery_available IS TRUE AND delivery_fee >= 0)",
    )
    op.drop_column("businesses", "delivery_info")
