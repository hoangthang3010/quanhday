import uuid

import pytest
from pydantic import ValidationError

from app.routers.management import _slugify
from app.schemas.management import BusinessCreateIn, LocationUpdateIn
from app.schemas.public import (
    BusinessEditProposalIn,
    BusinessLinkIn,
    BusinessProposalCreateIn,
)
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
        menu=[{"name": "Phở bò", "category_name": "Món chính", "price": 55000}],
    )
    assert payload.lat is None
    assert payload.lng is None
    assert payload.hours == []
    assert payload.menu[0].category_name == "Món chính"


def test_public_business_proposals_allow_missing_coordinates_and_validate_links():
    payload = BusinessProposalCreateIn(
        name="Quán mẫu",
        category_id=uuid.uuid4(),
        area_id=uuid.uuid4(),
        links=[
            {
                "kind": "review",
                "label": "Bài review",
                "url": "https://example.com/review",
            }
        ],
        menu=[{"name": "Phở bò", "category_name": "Món chính", "price": 55000}],
    )
    assert payload.lat is None
    assert payload.lng is None
    assert payload.links[0].kind == "review"
    assert payload.menu[0].price == 55000

    with pytest.raises(ValidationError, match="http hoặc https"):
        BusinessLinkIn(kind="social", label="Trang lạ", url="javascript:alert(1)")
    with pytest.raises(ValidationError, match="lat và lng"):
        BusinessProposalCreateIn(
            name="Quán mẫu",
            category_id=uuid.uuid4(),
            area_id=uuid.uuid4(),
            lat=20.99,
        )
    with pytest.raises(ValidationError, match="Tên quán"):
        BusinessProposalCreateIn(
            name="   ",
            category_id=uuid.uuid4(),
            area_id=uuid.uuid4(),
        )


def test_edit_proposal_requires_a_change_and_coordinates_as_a_pair():
    with pytest.raises(ValidationError, match="ít nhất một thông tin"):
        BusinessEditProposalIn(submitter_name="Người dùng")
    with pytest.raises(ValidationError, match="lat và lng"):
        BusinessEditProposalIn(lat=20.99)
    with pytest.raises(ValidationError, match="không được để trống"):
        BusinessEditProposalIn(name=None)
    assert BusinessEditProposalIn(phone="0123456789").phone == "0123456789"


def test_postgis_point_uses_longitude_then_latitude_and_slug_handles_vietnamese():
    point = location_point(20.9955, 105.9455)
    assert point is not None
    assert point.data == "POINT(105.9455 20.9955)"
    assert point.srid == 4326
    assert _slugify("Bánh Mì Đặc Biệt") == "banh-mi-dac-biet"
