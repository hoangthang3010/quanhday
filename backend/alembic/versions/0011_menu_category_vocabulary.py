"""Seed common menu category vocabulary."""

import unicodedata
import uuid

from alembic import op
import sqlalchemy as sa

revision = "0011_menu_category_vocabulary"
down_revision = "0010_ocr_menu_corrections"
branch_labels = None
depends_on = None

CATEGORY_TERMS = (
    "món khai vị",
    "món chính",
    "món đặc sản",
    "món phụ",
    "món ăn kèm",
    "tráng miệng",
    "món tráng miệng",
    "đồ uống",
    "thức uống",
    "appetizer",
    "main course",
    "dessert",
    "beverage",
    "drink",
    "starter",
    "combo",
    "món chay",
    "đồ ăn vặt",
)


def _normalized(value: str) -> str:
    folded = unicodedata.normalize("NFD", value)
    folded = "".join(char for char in folded if unicodedata.category(char) != "Mn")
    return folded.lower().replace("đ", "d")


def upgrade() -> None:
    terms = sa.table(
        "ocr_vocabulary_terms",
        sa.column("id", sa.Uuid(as_uuid=True)),
        sa.column("term", sa.String()),
        sa.column("normalized_term", sa.String()),
    )
    for term in CATEGORY_TERMS:
        normalized_term = _normalized(term)
        insert = terms.insert().from_select(
            ["id", "term", "normalized_term"],
            sa.select(
                sa.literal(
                    uuid.uuid5(
                        uuid.NAMESPACE_URL,
                        f"quanhday:ocr-vocabulary:{normalized_term}",
                    ),
                    type_=terms.c.id.type,
                ),
                sa.literal(term, type_=terms.c.term.type),
                sa.literal(normalized_term, type_=terms.c.normalized_term.type),
            ).where(
                ~sa.exists(
                    sa.select(1)
                    .select_from(terms)
                    .where(terms.c.normalized_term == normalized_term)
                )
            ),
        )
        op.execute(insert)


def downgrade() -> None:
    terms = sa.table(
        "ocr_vocabulary_terms",
        sa.column("id", sa.Uuid(as_uuid=True)),
    )
    op.execute(
        terms.delete().where(
            terms.c.id.in_(
                [
                    uuid.uuid5(
                        uuid.NAMESPACE_URL,
                        f"quanhday:ocr-vocabulary:{_normalized(term)}",
                    )
                    for term in CATEGORY_TERMS
                ]
            )
        )
    )
