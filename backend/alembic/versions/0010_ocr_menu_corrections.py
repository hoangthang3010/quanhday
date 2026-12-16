"""Seed common menu OCR corrections."""

import unicodedata
import uuid

from alembic import op
import sqlalchemy as sa

revision = "0010_ocr_menu_corrections"
down_revision = "0009_business_price_range"
branch_labels = None
depends_on = None

CORRECTION_TERMS = (
    "phở bò truyền thống",
    "chả giò truyền thống",
    "bò tái chanh",
    "bánh xèo miền Tây",
    "xôi xoài",
    "trà đào cam sả",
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
    for term in CORRECTION_TERMS:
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
                    for term in CORRECTION_TERMS
                ]
            )
        )
    )
