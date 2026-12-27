import uuid

import pytest
from pydantic import ValidationError

from app.routers.management import _slugify
from app.schemas.management import BusinessCreateIn, LocationUpdateIn
from app.schemas.public import (
    BusinessEditProposalIn,
    BusinessLinkIn,
    BusinessProposalCreateIn,
    BusinessQualityComplaintIn,
)
from app.services.management import location_point
from app.services.menu_vocabulary import correct_service_name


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


def test_business_creation_accepts_multiple_categories_with_primary_first():
    primary_category_id = uuid.uuid4()
    secondary_category_id = uuid.uuid4()
    payload = BusinessCreateIn(
        name="Quán mẫu",
        category_id=primary_category_id,
        category_ids=[primary_category_id, secondary_category_id],
        area_id=uuid.uuid4(),
    )
    assert payload.category_ids == [primary_category_id, secondary_category_id]

    with pytest.raises(ValidationError, match="đầu tiên"):
        BusinessCreateIn(
            name="Quán mẫu",
            category_id=primary_category_id,
            category_ids=[secondary_category_id, primary_category_id],
            area_id=uuid.uuid4(),
        )
    with pytest.raises(ValidationError, match="không chọn trùng"):
        BusinessCreateIn(
            name="Quán mẫu",
            category_id=primary_category_id,
            category_ids=[primary_category_id, primary_category_id],
            area_id=uuid.uuid4(),
        )


def test_public_business_proposals_allow_missing_coordinates_and_validate_links():
    primary_category_id = uuid.uuid4()
    secondary_category_id = uuid.uuid4()
    payload = BusinessProposalCreateIn(
        name="Quán mẫu",
        category_id=primary_category_id,
        category_ids=[primary_category_id, secondary_category_id],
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
    assert payload.category_ids == [primary_category_id, secondary_category_id]
    assert payload.links[0].kind == "review"
    assert payload.menu[0].price == 55000
    delivery = BusinessProposalCreateIn(
        name="Quán giao hàng",
        category_id=uuid.uuid4(),
        area_id=uuid.uuid4(),
        delivery_available=True,
        delivery_info="Giao trong khu vực Ocean Park",
    )
    assert delivery.delivery_info == "Giao trong khu vực Ocean Park"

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
    with pytest.raises(ValidationError, match="thông tin giao hàng"):
        BusinessProposalCreateIn(
            name="Quán mẫu",
            category_id=uuid.uuid4(),
            area_id=uuid.uuid4(),
            delivery_available=False,
            delivery_info="Giao toàn khu vực",
        )


def test_edit_proposal_requires_a_change_and_coordinates_as_a_pair():
    with pytest.raises(ValidationError, match="ít nhất một thông tin"):
        BusinessEditProposalIn(submitter_name="Người dùng")
    with pytest.raises(ValidationError, match="lat và lng"):
        BusinessEditProposalIn(lat=20.99)
    with pytest.raises(ValidationError, match="không được để trống"):
        BusinessEditProposalIn(name=None)
    assert BusinessEditProposalIn(phone="0123456789").phone == "0123456789"


def test_edit_proposal_accepts_multiple_categories():
    primary_category_id = uuid.uuid4()
    secondary_category_id = uuid.uuid4()
    payload = BusinessEditProposalIn(
        category_id=primary_category_id,
        category_ids=[primary_category_id, secondary_category_id],
    )
    assert payload.category_ids == [primary_category_id, secondary_category_id]


def test_quality_complaint_requires_nonblank_note_and_trims_it():
    assert BusinessQualityComplaintIn(note="  Dịch vụ không tốt  ").note == "Dịch vụ không tốt"
    with pytest.raises(ValidationError, match="nội dung khiếu nại"):
        BusinessQualityComplaintIn(note="   ")


def test_postgis_point_uses_longitude_then_latitude_and_slug_handles_vietnamese():
    point = location_point(20.9955, 105.9455)
    assert point is not None
    assert point.data == "POINT(105.9455 20.9955)"
    assert point.srid == 4326
    assert _slugify("Bánh Mì Đặc Biệt") == "banh-mi-dac-biet"


def test_ocr_vocabulary_corrects_names_using_admin_terms():
    assert correct_service_name("Bun ca cham", ["bún cá chấm"]) == "Bún cá chấm"
