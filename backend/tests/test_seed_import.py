import asyncio
import uuid
from types import SimpleNamespace

import pytest

from app.scripts import seed
from app.services.seed_import import (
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

    monkeypatch.setattr(seed, "_ensure_coming_soon_categories", no_op)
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
