"""Allow quality complaints in business suggestions."""

from alembic import op

revision = "0013_quality_complaints"
down_revision = "0012_business_categories"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_business_suggestions_kind", "business_suggestions", type_="check")
    op.create_check_constraint(
        "ck_business_suggestions_kind",
        "business_suggestions",
        "kind IN ('new_business', 'edit_business', 'closed_business', 'quality_complaint')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_business_suggestions_kind", "business_suggestions", type_="check")
    op.create_check_constraint(
        "ck_business_suggestions_kind",
        "business_suggestions",
        "kind IN ('new_business', 'edit_business', 'closed_business')",
    )
