"""Initial Quanh Đây schema with nullable PostGIS locations.

Revision ID: 0001_initial
"""
from alembic import op
import sqlalchemy as sa
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    timestamp = sa.DateTime(timezone=True)

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(20), nullable=False, server_default="owner"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("role IN ('owner', 'admin')", name="ck_users_role"),
    )
    op.create_table(
        "categories",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("parent_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("categories.id", ondelete="SET NULL")),
        sa.Column("slug", sa.String(120), nullable=False, unique=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("coming_soon", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_categories_parent_id", "categories", ["parent_id"])
    op.create_table(
        "areas",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("parent_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("areas.id", ondelete="SET NULL")),
        sa.Column("slug", sa.String(120), nullable=False, unique=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_areas_parent_id", "areas", ["parent_id"])
    op.create_table(
        "businesses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("category_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("area_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("areas.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("slug", sa.String(180), nullable=False, unique=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("address", sa.Text()),
        sa.Column("sub_area_text", sa.Text()),
        sa.Column("phone", sa.String(40)),
        sa.Column("zalo", sa.String(500)),
        sa.Column("facebook", sa.String(500)),
        sa.Column("website", sa.String(500)),
        sa.Column("price_level", sa.SmallInteger()),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("location", Geography(geometry_type="POINT", srid=4326, spatial_index=False)),
        sa.Column("has_location", sa.Boolean(), sa.Computed("location IS NOT NULL", persisted=True), nullable=False),
        sa.Column("deleted_at", timestamp),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('pending', 'approved', 'hidden')", name="ck_businesses_status"),
        sa.CheckConstraint("price_level IS NULL OR price_level BETWEEN 1 AND 4", name="ck_businesses_price_level"),
    )
    op.create_index("ix_businesses_category_status", "businesses", ["category_id", "status"])
    op.create_index("ix_businesses_area_status", "businesses", ["area_id", "status"])
    op.create_index("ix_businesses_owner_id", "businesses", ["owner_id"])
    op.create_index("ix_businesses_has_location", "businesses", ["has_location"])
    op.create_index("ix_businesses_location_gist", "businesses", ["location"], postgresql_using="gist")
    op.create_table(
        "menu_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("business_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("price", sa.Integer()),
        sa.Column("image_url", sa.String(1000)),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("price IS NULL OR price >= 0", name="ck_menu_items_price"),
    )
    op.create_index("ix_menu_items_business_active", "menu_items", ["business_id", "is_active"])
    op.create_index(
        "ix_menu_items_business_active_price",
        "menu_items",
        ["business_id", "is_active", "price"],
    )
    op.create_table(
        "business_hours",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("business_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("weekday", sa.SmallInteger(), nullable=False),
        sa.Column("opens_at", sa.Time(), nullable=False),
        sa.Column("closes_at", sa.Time(), nullable=False),
        sa.CheckConstraint("weekday BETWEEN 0 AND 6", name="ck_business_hours_weekday"),
    )
    op.create_index("ix_business_hours_business_weekday", "business_hours", ["business_id", "weekday"])
    op.create_table(
        "business_images",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("business_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("image_url", sa.String(1000), nullable=False),
        sa.Column("alt_text", sa.String(300)),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_business_images_business_order", "business_images", ["business_id", "sort_order"])


def downgrade() -> None:
    op.drop_index("ix_business_images_business_order", table_name="business_images")
    op.drop_table("business_images")
    op.drop_index("ix_business_hours_business_weekday", table_name="business_hours")
    op.drop_table("business_hours")
    op.drop_index("ix_menu_items_business_active", table_name="menu_items")
    op.drop_index("ix_menu_items_business_active_price", table_name="menu_items")
    op.drop_table("menu_items")
    op.drop_index("ix_businesses_location_gist", table_name="businesses")
    op.drop_index("ix_businesses_has_location", table_name="businesses")
    op.drop_index("ix_businesses_owner_id", table_name="businesses")
    op.drop_index("ix_businesses_area_status", table_name="businesses")
    op.drop_index("ix_businesses_category_status", table_name="businesses")
    op.drop_table("businesses")
    op.drop_index("ix_areas_parent_id", table_name="areas")
    op.drop_table("areas")
    op.drop_index("ix_categories_parent_id", table_name="categories")
    op.drop_table("categories")
    op.drop_table("users")
