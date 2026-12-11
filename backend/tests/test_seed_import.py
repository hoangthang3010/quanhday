import pytest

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


def test_duplicate_slugs_fail_with_a_record_number():
    row = {
        "slug": "same-shop",
        "name": "Shop",
        "category": "cafe",
        "area": "ocean-park",
    }
    with pytest.raises(SeedValidationError, match="Bản ghi 2 .*slug bị trùng"):
        validate_records([row, row])
