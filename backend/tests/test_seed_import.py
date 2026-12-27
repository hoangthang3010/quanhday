import asyncio
import uuid
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app.scripts import seed
from app.services.seed_import import (
    CATEGORY_NAMES,
    LEGACY_COMING_SOON_CATEGORIES,
    SERVICE_CATEGORY_GROUPS,
    SeedValidationError,
    is_outside_ocean_park,
    parse_coordinates,
    validate_record,
    validate_records,
)


def test_missing_coordinates_stay_null_for_common_empty_values():
    assert parse_coordinates(None, None, 1, "shop") == (None, None)
    assert parse_coordinates("N/A", "N/A", 1, "shop") == (None, None)
    assert parse_coordinates("0,0", "0,0", 1, "shop") == (None, None)
    assert parse_coordinates("-", 105.9, 1, "shop") == (None, None)


def test_coordinates_are_kept_as_latitude_then_longitude():
    assert parse_coordinates(20.99, 105.94, 1, "shop") == (20.99, 105.94)


def test_zero_zero_bulk_location_is_treated_as_missing():
    assert parse_coordinates(0, 0, 1, "shop") == (None, None)


def test_coordinate_bounds_report_record_and_slug():
    with pytest.raises(SeedValidationError, match="Bản ghi 3 .*lat=.*ngoài phạm vi"):
        parse_coordinates(91, 105, 3, "bad-shop")


def test_ocean_park_location_warning_bounds_detect_swapped_coordinates():
    assert not is_outside_ocean_park(20.9955, 105.9455)
    assert is_outside_ocean_park(105.9455, 20.9955)


def test_record_normalizes_missing_coordinates_and_hour_intervals():
    row = validate_record(
        {
            "slug": "sample-cafe",
            "name": "Sample Cafe",
            "category": "cafe",
            "area": "ocean-park",
            "lat": None,
            "lng": None,
            "hours": {"mon": ["08:00", "21:00"]},
        },
        1,
    )
    assert row["lat"] is None
    assert row["lng"] is None
    assert row["hours"][0][0] == 0


def test_service_modes_validate_exclusive_online_only_mode():
    row = {
        "slug": "online-cafe",
        "name": "Online Cafe",
        "category": "cafe",
        "area": "ocean-park",
        "service_modes": ["online_only"],
    }
    assert validate_record(row, 1)["service_modes"] == ["online_only"]

    row["service_modes"] = ["online_only", "delivery"]
    with pytest.raises(SeedValidationError, match="online_only không thể kết hợp"):
        validate_record(row, 1)


def test_duplicate_slugs_fail_with_a_record_number():
    row = {
        "slug": "same-shop",
        "name": "Shop",
        "category": "cafe",
        "area": "ocean-park",
    }
    with pytest.raises(SeedValidationError, match="Bản ghi 2 .*slug bị trùng"):
        validate_records([row, row])


def test_new_business_has_required_fields_before_flush(monkeypatch):
    category = SimpleNamespace(id=uuid.uuid4())
    area = SimpleNamespace(id=uuid.uuid4())

    async def no_op(*_args):
        return None

    async def get_category(*_args):
        return category

    async def get_area(*_args):
        return area

    monkeypatch.setattr(seed, "_ensure_category_catalog", no_op)
    monkeypatch.setattr(seed, "_get_or_create_category", get_category)
    monkeypatch.setattr(seed, "_get_or_create_area", get_area)

    class ImportSession:
        business = None

        async def scalar(self, _statement):
            return None

        def add(self, instance):
            if isinstance(instance, seed.Business):
                self.business = instance

        async def flush(self):
            assert self.business is not None
            assert self.business.category_id == category.id
            assert self.business.area_id == area.id
            assert self.business.name == "Sample Cafe"

        async def execute(self, _statement):
            return None

        def add_all(self, _instances):
            pass

        async def commit(self):
            pass

    row = {
        "slug": "sample-cafe",
        "name": "Sample Cafe",
        "category": "cafe",
        "area": "ocean-park",
        "lat": None,
        "lng": None,
        "description": None,
        "address": None,
        "sub_area_text": None,
        "phone": None,
        "zalo": None,
        "facebook": None,
        "website": None,
        "price_level": None,
        "service_modes": [],
        "status": "approved",
        "hours": [],
        "menu": [],
        "images": [],
    }

    summary = asyncio.run(seed.import_records([row], ImportSession()))

    assert summary["added"] == 1


def test_category_catalog_creates_services_and_preserves_food_parents():
    class CategorySession:
        def __init__(self):
            food_parent_id = uuid.uuid4()
            self.categories = {
                "an-uong": seed.Category(
                    id=food_parent_id,
                    slug="an-uong",
                    name="Ăn uống",
                    sort_order=1,
                ),
                "cafe": seed.Category(
                    id=uuid.uuid4(),
                    parent_id=food_parent_id,
                    slug="cafe",
                    name="Cà phê cũ",
                ),
                "spa": seed.Category(
                    id=uuid.uuid4(),
                    slug="spa",
                    name="Spa",
                    coming_soon=True,
                    is_active=True,
                ),
            }
            self.food_parent_id = food_parent_id
            self.food_child_parent_id = self.categories["cafe"].parent_id
            self.pending = []

        async def scalar(self, statement):
            for criterion in statement._where_criteria:
                if getattr(criterion.left, "key", None) == "slug":
                    return self.categories.get(criterion.right.value)
            raise AssertionError("Expected a category slug lookup.")

        def add(self, category):
            self.pending.append(category)

        async def flush(self):
            for category in self.pending:
                if category.id is None:
                    category.id = uuid.uuid4()
                self.categories[category.slug] = category
            self.pending.clear()

    session = CategorySession()
    asyncio.run(seed._ensure_category_catalog(session))

    assert len(SERVICE_CATEGORY_GROUPS) == 10
    assert sum(len(children) for _, _, children in SERVICE_CATEGORY_GROUPS) == 56
    assert len(session.categories) == 1 + len(CATEGORY_NAMES) + 10 + 56 + 1
    assert session.categories["an-uong"].sort_order == 1
    assert session.categories["cafe"].parent_id == session.food_child_parent_id

    shopping = session.categories["mua-sam"]
    pharmacy = session.categories["hieu-thuoc"]
    health = session.categories["suc-khoe"]
    assert shopping.name == "Mua sắm"
    assert shopping.sort_order == 2
    assert pharmacy.name == "Hiệu thuốc"
    assert pharmacy.parent_id == health.id
    assert session.categories["spa"].coming_soon is False
    assert session.categories["spa"].is_active is False
    first_pass_ids = {
        slug: category.id for slug, category in session.categories.items()
    }
    asyncio.run(seed._ensure_category_catalog(session))
    assert len(session.categories) == len(first_pass_ids)
    assert {slug: category.id for slug, category in session.categories.items()} == first_pass_ids


def test_unknown_seed_category_is_not_silently_attached_to_food():
    class EmptyCategorySession:
        async def scalar(self, statement):
            return None

    with pytest.raises(SeedValidationError, match="chưa có trong taxonomy seed"):
        asyncio.run(seed._get_or_create_category(EmptyCategorySession(), "unknown-service"))
