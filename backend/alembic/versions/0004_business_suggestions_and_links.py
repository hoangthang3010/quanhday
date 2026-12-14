"""Add public business suggestions and multiple external links."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_business_suggestions_and_links"
down_revision = "0003_business_service_modes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    timestamp = sa.DateTime(timezone=True)

    op.create_table(
        "business_links",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "business_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("businesses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("label", sa.String(120), nullable=False),
        sa.Column("url", sa.String(1000), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("kind IN ('social', 'review')", name="ck_business_links_kind"),
    )
    op.create_index(
        "ix_business_links_business_order", "business_links", ["business_id", "sort_order"]
    )

    op.create_table(
        "business_suggestions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column(
            "business_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("businesses.id", ondelete="SET NULL"),
        ),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("submitter_name", sa.String(160)),
        sa.Column("submitter_contact", sa.String(320)),
        sa.Column("note", sa.Text()),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column(
            "reviewed_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
        ),
        sa.Column("review_note", sa.Text()),
        sa.Column("reviewed_at", timestamp),
        sa.Column("created_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", timestamp, nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "kind IN ('new_business', 'edit_business')", name="ck_business_suggestions_kind"
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_business_suggestions_status",
        ),
    )
    op.create_index(
        "ix_business_suggestions_status_created",
        "business_suggestions",
        ["status", "created_at"],
    )
    op.create_index(
        "ix_business_suggestions_business_id", "business_suggestions", ["business_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_business_suggestions_business_id", table_name="business_suggestions")
    op.drop_index("ix_business_suggestions_status_created", table_name="business_suggestions")
    op.drop_table("business_suggestions")
    op.drop_index("ix_business_links_business_order", table_name="business_links")
    op.drop_table("business_links")
