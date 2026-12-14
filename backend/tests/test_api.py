import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.schemas.management import BusinessCreateIn
from app.schemas.public import BusinessOut

client = TestClient(app)


def test_health_and_openapi_are_available():
    assert client.get("/health").json() == {"status": "ok"}
    schema = client.get("/openapi.json").json()
    assert "/api/v1/businesses" in schema["paths"]
    assert "/api/v1/businesses/{slug}" in schema["paths"]
    assert "/api/v1/businesses/{slug}/suggestions" in schema["paths"]
    assert "/api/v1/business-suggestions" in schema["paths"]
    assert "/api/v1/admin/suggestions" in schema["paths"]


def test_radius_search_requires_latitude_and_longitude_together():
    response = client.get("/api/v1/businesses", params={"lat": 20.99})
    assert response.status_code == 422


def test_business_schema_keeps_absent_coordinates_null():
    output = BusinessOut(
        id="00000000-0000-0000-0000-000000000001",
        slug="no-location",
        name="No Location",
        description=None,
        address="Ocean Park",
        sub_area=None,
        category_slug="cafe",
        area_slug="ocean-park",
        phone=None,
        zalo=None,
        facebook=None,
        website=None,
        price_level=None,
        lat=None,
        lng=None,
        has_location=False,
    )
    assert output.model_dump()["lat"] is None
    assert output.model_dump()["lng"] is None
    assert output.model_dump()["has_location"] is False


def test_business_schema_defaults_links_to_an_empty_list():
    output = BusinessOut(
        id="00000000-0000-0000-0000-000000000001",
        slug="sample",
        name="Sample",
        description=None,
        address=None,
        sub_area=None,
        category_slug="quan-an",
        area_slug="ocean-park",
        phone=None,
        zalo=None,
        facebook=None,
        website=None,
        price_level=None,
        lat=None,
        lng=None,
        has_location=False,
    )
    assert output.links == []


def test_service_modes_do_not_allow_online_only_with_in_person_services():
    with pytest.raises(ValidationError, match="Chỉ bán online"):
        BusinessCreateIn(
            name="Sample",
            category_id="00000000-0000-0000-0000-000000000001",
            area_id="00000000-0000-0000-0000-000000000002",
            service_modes=["online_only", "dine_in"],
        )
