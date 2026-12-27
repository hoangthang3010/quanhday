import uuid

from sqlalchemy import create_engine, select

from app.models import Category
from app.services.businesses import _descendant_ids


def test_parent_category_filter_includes_children_and_grandchildren():
    root_id, child_id, grandchild_id, unrelated_id = (uuid.uuid4() for _ in range(4))
    engine = create_engine("sqlite:///:memory:")
    Category.__table__.create(engine)

    with engine.begin() as connection:
        connection.execute(
            Category.__table__.insert(),
            [
                {
                    "id": root_id,
                    "parent_id": None,
                    "slug": "mua-sam",
                    "name": "Mua sắm",
                    "sort_order": 2,
                },
                {
                    "id": child_id,
                    "parent_id": root_id,
                    "slug": "sieu-thi",
                    "name": "Siêu thị",
                    "sort_order": 201,
                },
                {
                    "id": grandchild_id,
                    "parent_id": child_id,
                    "slug": "mini-mart",
                    "name": "Mini mart",
                    "sort_order": 1,
                },
                {
                    "id": unrelated_id,
                    "parent_id": None,
                    "slug": "suc-khoe",
                    "name": "Sức khỏe",
                    "sort_order": 3,
                },
            ],
        )

        root_matches = set(
            connection.execute(select(_descendant_ids(Category, "mua-sam").c.id)).scalars()
        )
        child_matches = set(
            connection.execute(select(_descendant_ids(Category, "sieu-thi").c.id)).scalars()
        )

    assert root_matches == {root_id, child_id, grandchild_id}
    assert child_matches == {child_id, grandchild_id}
    assert unrelated_id not in root_matches
