import uuid

import pytest
from pydantic import ValidationError

from app.routers.management import _slugify
from app.schemas.management import BusinessCreateIn, LocationUpdateIn
from app.services.management import location_point


def test_location_inputs_require_a_valid_coordinate_pair():
    assert LocationUpdateIn(lat=None, lng=None).lat is None
    with pytest.raises(ValidationError, match="lat và lng"):
        LocationUpdateIn(lat=20.99)
    with pytest.raises(ValidationError, match="0,0"):
        LocationUpdateIn(lat=0, lng=0)
    with pytest.raises(ValidationError):
        LocationUpdateIn(lat=91, lng=105.9)


def test_business_creation_allows_missing_coordinates_without_zero_defaults():
    payload = BusinessCreateIn(
        name="Quán mẫu",
        category_id=uuid.uuid4(),
        area_id=uuid.uuid4(),
    )
    assert payload.lat is None
    assert payload.lng is None
    assert payload.hours == []


def test_postgis_point_uses_longitude_then_latitude_and_slug_handles_vietnamese():
    point = location_point(20.9955, 105.9455)
    assert point is not None
    assert point.data == "POINT(105.9455 20.9955)"
    assert point.srid == 4326
    assert _slugify("Bánh Mì Đặc Biệt") == "banh-mi-dac-biet"
