import asyncio
import json
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request

from app.core.security import get_admin_user, get_business_manager
from app.core.rate_limit import PUBLIC_DEVICE_COOKIE, PublicDataRateLimitMiddleware
from app.db.session import get_session
from app.main import app
from app.routers import management, public
from app.schemas.management import BusinessCreateIn, BusinessUpdateIn
from app.schemas.public import BusinessOut, BusinessProposalCreateIn

client = TestClient(app)


@pytest.fixture(autouse=True)
def avoid_database_calls_from_rate_limit_middleware(monkeypatch):
    async def not_blacklisted(_device_hash):
        return False

    async def record_violation(_device_hash):
        return False

    monkeypatch.setattr(
        PublicDataRateLimitMiddleware,
        "_is_device_blacklisted",
        staticmethod(not_blacklisted),
    )
    monkeypatch.setattr(
        PublicDataRateLimitMiddleware,
        "_record_device_violation",
        staticmethod(record_violation),
    )


def test_public_data_rate_limiter_rejects_bursts_and_expires_old_requests():
    now = [0.0]
    limiter = PublicDataRateLimitMiddleware(
        app,
        api_prefix="/api/v1",
        max_requests=2,
        window_seconds=60,
        clock=lambda: now[0],
    )

    assert limiter._allow_request("192.0.2.1", now[0]) == (True, 0)
    assert limiter._allow_request("192.0.2.1", now[0]) == (True, 0)
    assert limiter._allow_request("192.0.2.1", now[0]) == (False, 60)

    now[0] = 60.0
    assert limiter._allow_request("192.0.2.1", now[0]) == (True, 0)


def test_map_viewport_requests_do_not_consume_regular_ip_quota():
    rate_limited_app = FastAPI()
    rate_limited_app.add_middleware(
        PublicDataRateLimitMiddleware,
        api_prefix="/api/v1",
        max_requests=1,
        clock=lambda: 0.0,
    )

    @rate_limited_app.get("/api/v1/businesses")
    async def businesses():
        return {"items": []}

    rate_limited_client = TestClient(rate_limited_app)
    assert rate_limited_client.get("/api/v1/businesses").status_code == 200
    assert rate_limited_client.get("/api/v1/businesses").status_code == 429
    assert (
        rate_limited_client.get(
            "/api/v1/businesses?west=1&south=2&east=3&north=4"
        ).status_code
        == 200
    )


@pytest.mark.parametrize(
    ("method", "path", "expected"),
    [
        ("GET", "/api/v1/businesses", True),
        ("GET", "/api/v1/businesses/slug", True),
        ("GET", "/api/v1/businesses/id/menu", True),
        ("POST", "/api/v1/businesses", False),
        ("GET", "/api/v1/categories", False),
        ("GET", "/api/v1/businesses-extra", False),
    ],
)
def test_public_data_rate_limiter_only_matches_business_reads(method, path, expected):
    limiter = PublicDataRateLimitMiddleware(app, api_prefix="/api/v1")
    request = client.build_request(method, path)

    assert limiter._is_public_data_request(request) is expected


@pytest.mark.parametrize(
    ("path", "expected"),
    [
        ("/api/v1/businesses?west=1&south=2&east=3&north=4", True),
        ("/api/v1/businesses?west=1&south=2&east=3", False),
        ("/api/v1/businesses/sample?west=1&south=2&east=3&north=4", False),
        ("/api/v1/businesses", False),
    ],
)
def test_map_viewport_request_requires_complete_bounds(path, expected):
    limiter = PublicDataRateLimitMiddleware(app, api_prefix="/api/v1", max_requests=1)
    path_info, _, query = path.partition("?")
    request = Request(
        {
            "type": "http",
            "method": "GET",
            "scheme": "http",
            "path": path_info,
            "query_string": query.encode(),
            "headers": [],
            "server": ("testserver", 80),
            "client": ("127.0.0.1", 1234),
        }
    )

    assert limiter._is_map_viewport_request(request) is expected


def test_map_viewport_requests_have_separate_higher_limit():
    limiter = PublicDataRateLimitMiddleware(app, api_prefix="/api/v1", max_requests=1)

    assert limiter._allow_request("192.0.2.1", 0.0) == (True, 0)
    for _ in range(600):
        assert limiter._allow_request("192.0.2.1", 0.0, map_viewport=True) == (True, 0)
    assert limiter._allow_request("192.0.2.1", 0.0, map_viewport=True) == (False, 60)
    assert limiter._allow_request("192.0.2.1", 0.0) == (False, 60)


def test_public_data_rate_limiter_uses_cloudflare_client_ip_when_valid():
    limiter = PublicDataRateLimitMiddleware(app, api_prefix="/api/v1")
    request = SimpleNamespace(
        headers={"cf-connecting-ip": "2001:db8::1"},
        client=SimpleNamespace(host="127.0.0.1"),
    )

    assert limiter._client_ip(request) == "2001:db8::1"


def test_public_business_endpoint_returns_429_with_retry_after_and_cors(monkeypatch):
    async def not_blacklisted(_device_hash):
        return False

    async def record_violation(_device_hash):
        return False

    monkeypatch.setattr(
        PublicDataRateLimitMiddleware,
        "_is_device_blacklisted",
        staticmethod(not_blacklisted),
    )
    monkeypatch.setattr(
        PublicDataRateLimitMiddleware,
        "_record_device_violation",
        staticmethod(record_violation),
    )

    rate_limited_app = FastAPI()
    rate_limited_app.add_middleware(
        PublicDataRateLimitMiddleware,
        api_prefix="/api/v1",
        max_requests=1,
        clock=lambda: 0.0,
    )
    rate_limited_app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @rate_limited_app.get("/api/v1/businesses")
    async def businesses():
        return {"items": []}

    rate_limited_client = TestClient(rate_limited_app)
    first_response = rate_limited_client.get("/api/v1/businesses")
    assert first_response.status_code == 200
    assert PUBLIC_DEVICE_COOKIE in first_response.headers["set-cookie"]

    response = rate_limited_client.get(
        "/api/v1/businesses",
        headers={"Origin": "http://localhost:3000"},
    )
    assert response.status_code == 429
    assert response.headers["retry-after"] == "60"
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_browser_is_permanently_blocked_after_three_distinct_rate_limit_incidents(monkeypatch):
    blocked_devices = set()
    violations = {}
    last_violation_at = {}
    now = [0.0]

    async def is_blacklisted(device_hash):
        return device_hash in blocked_devices

    async def record_violation(device_hash):
        if now[0] - last_violation_at.get(device_hash, float("-inf")) >= 300:
            violations[device_hash] = violations.get(device_hash, 0) + 1
            last_violation_at[device_hash] = now[0]
        if violations[device_hash] >= 3:
            blocked_devices.add(device_hash)
            return True
        return False

    monkeypatch.setattr(
        PublicDataRateLimitMiddleware,
        "_is_device_blacklisted",
        staticmethod(is_blacklisted),
    )
    monkeypatch.setattr(
        PublicDataRateLimitMiddleware,
        "_record_device_violation",
        staticmethod(record_violation),
    )

    rate_limited_app = FastAPI()
    rate_limited_app.add_middleware(
        PublicDataRateLimitMiddleware,
        api_prefix="/api/v1",
        max_requests=1,
        clock=lambda: now[0],
    )

    @rate_limited_app.get("/api/v1/businesses")
    async def businesses():
        return {"items": []}

    rate_limited_client = TestClient(rate_limited_app)
    assert rate_limited_client.get("/api/v1/businesses").status_code == 200
    assert rate_limited_client.get("/api/v1/businesses").status_code == 429
    assert rate_limited_client.get("/api/v1/businesses").status_code == 429

    now[0] = 300.0
    assert rate_limited_client.get("/api/v1/businesses").status_code == 200
    assert rate_limited_client.get("/api/v1/businesses").status_code == 429

    now[0] = 600.0
    assert rate_limited_client.get("/api/v1/businesses").status_code == 200
    assert rate_limited_client.get("/api/v1/businesses").status_code == 403
    assert rate_limited_client.get("/api/v1/businesses").status_code == 403
    assert rate_limited_client.get("/api/v1/businesses").status_code == 403


@pytest.mark.parametrize("role", ["owner", "admin"])
def test_business_manager_accepts_owner_and_admin(role):
    user = SimpleNamespace(role=role)
    assert asyncio.run(get_business_manager(user)) is user


def test_business_manager_rejects_regular_user():
    with pytest.raises(HTTPException) as error:
        asyncio.run(get_business_manager(SimpleNamespace(role="user")))

    assert error.value.status_code == 403


def test_health_and_openapi_are_available():
    assert client.get("/health").json() == {"status": "ok"}
    schema = client.get("/openapi.json").json()
    assert "/api/v1/businesses" in schema["paths"]
    business_parameters = {
        parameter["name"]
        for parameter in schema["paths"]["/api/v1/businesses"]["get"]["parameters"]
    }
    assert "menu_q" in business_parameters
    assert "/api/v1/businesses/{slug}" in schema["paths"]
    assert "/api/v1/businesses/{slug}/suggestions" in schema["paths"]
    assert "/api/v1/businesses/{slug}/quality-complaints" in schema["paths"]
    assert "/api/v1/business-suggestions" in schema["paths"]
    assert "/api/v1/admin/suggestions" in schema["paths"]
    assert "/api/v1/admin/ocr-vocabulary" in schema["paths"]
    assert "/api/v1/ocr-vocabulary" in schema["paths"]
    assert "delete" in schema["paths"]["/api/v1/admin/businesses/{business_id}"]
    assert "/api/v1/geocoding/suggest" in schema["paths"]
    assert "/api/v1/menu-ocr" in schema["paths"]
    assert "/api/v1/text-correction" in schema["paths"]


def test_radius_search_requires_latitude_and_longitude_together():
    response = client.get("/api/v1/businesses", params={"lat": 20.99})
    assert response.status_code == 422


def test_business_search_can_filter_by_menu_item(monkeypatch):
    captured_filters = {}

    async def session_override():
        return object()

    async def list_businesses_override(_session, **filters):
        captured_filters.update(filters)
        return {
            "items": [],
            "total": 0,
            "page": 1,
            "page_size": 20,
            "missing_location_count": 0,
        }

    monkeypatch.setitem(app.dependency_overrides, get_session, session_override)
    monkeypatch.setattr(public, "list_businesses", list_businesses_override)
    response = client.get(
        "/api/v1/businesses",
        params={"area": "ocean-park", "menu_q": "Phở bò"},
    )

    assert response.status_code == 200
    assert captured_filters["menu_q"] == "Phở bò"


@pytest.mark.parametrize(
    ("role", "expected_status"),
    [("admin", "approved"), ("owner", "pending")],
)
def test_business_creation_status_depends_on_role(role, expected_status):
    user = SimpleNamespace(role=role)
    assert management._business_status_on_create(user) == expected_status


@pytest.mark.parametrize(
    ("role", "current_status", "expected_status"),
    [
        ("admin", "pending", "approved"),
        ("admin", "approved", "approved"),
        ("admin", "hidden", "hidden"),
        ("owner", "approved", "pending"),
        ("owner", "pending", "pending"),
        ("owner", "hidden", "hidden"),
    ],
)
def test_business_edit_status_depends_on_role(role, current_status, expected_status):
    user = SimpleNamespace(role=role)
    assert management._business_status_after_edit(current_status, user) == expected_status


def test_direct_admin_business_edit_sets_seed_protection_flag(monkeypatch):
    business = SimpleNamespace(
        id=uuid.uuid4(),
        name="Tên cũ",
        status="approved",
        price_min=None,
        price_max=None,
        admin_modified=False,
    )

    async def get_business(*_args):
        return business

    async def get_managed(*_args, **_kwargs):
        return business

    class FakeSession:
        async def commit(self):
            return None

    monkeypatch.setattr(management, "get_business_for_owner", get_business)
    monkeypatch.setattr(management, "get_managed_business", get_managed)
    admin = SimpleNamespace(id=uuid.uuid4(), role="admin")

    result = asyncio.run(
        management.update_business(
            business.id,
            BusinessUpdateIn(name="Tên admin sửa"),
            admin,
            FakeSession(),
        )
    )

    assert result.name == "Tên admin sửa"
    assert business.admin_modified is True


def test_owner_business_list_lets_admin_manage_all_businesses(monkeypatch):
    captured_filters = {}

    async def list_businesses_override(_session, **filters):
        captured_filters.update(filters)
        return {"items": [], "total": 0, "page": 1, "page_size": 30}

    monkeypatch.setitem(
        app.dependency_overrides,
        get_business_manager,
        lambda: SimpleNamespace(id=uuid.uuid4(), role="admin"),
    )
    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: object())
    monkeypatch.setattr(management, "list_managed_businesses", list_businesses_override)

    response = client.get("/api/v1/owner/businesses")

    assert response.status_code == 200
    assert captured_filters["owner_id"] is None


def test_business_proposal_validates_price_range():
    base = {
        "name": "Bếp Nhà",
        "category_id": str(uuid.uuid4()),
        "area_id": str(uuid.uuid4()),
    }

    proposal = BusinessProposalCreateIn(**base, price_min=25_000)
    assert proposal.price_min == 25_000
    assert proposal.price_max is None

    with pytest.raises(ValidationError, match="Mức giá từ không thể cao hơn mức giá đến"):
        BusinessProposalCreateIn(**base, price_min=100_000, price_max=50_000)


def test_geocoding_search_is_available_without_authentication(monkeypatch):
    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return [{"display_name": "Ocean Park", "lat": "20.9955", "lon": "105.9455"}]

    class FakeAsyncClient:
        def __init__(self, **_kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def get(self, *_args, **_kwargs):
            return FakeResponse()

    monkeypatch.setattr(management.httpx, "AsyncClient", FakeAsyncClient)
    monkeypatch.setattr(management, "_geocode_cache", {})
    monkeypatch.setattr(management, "_last_nominatim_request", 0.0)

    response = client.get("/api/v1/geocoding/search", params={"q": "Ocean Park"})

    assert response.status_code == 200
    assert response.json()["results"] == [
        {"display_name": "Ocean Park", "lat": 20.9955, "lng": 105.9455}
    ]


def test_photon_suggestions_are_public_and_convert_coordinates(monkeypatch):
    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "features": [
                    {
                        "geometry": {"coordinates": [105.9455, 20.9955]},
                        "properties": {
                            "name": "Vinhomes Ocean Park",
                            "city": "Gia Lâm",
                            "state": "Hà Nội",
                            "country": "Việt Nam",
                        },
                    }
                ]
            }

    class FakeAsyncClient:
        def __init__(self, **_kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def get(self, *_args, **_kwargs):
            return FakeResponse()

    monkeypatch.setattr(management.httpx, "AsyncClient", FakeAsyncClient)
    monkeypatch.setattr(management, "_photon_cache", {})
    monkeypatch.setattr(management, "_last_photon_request", 0.0)

    response = client.get("/api/v1/geocoding/suggest", params={"q": "Vinhomes Ocean Park"})

    assert response.status_code == 200
    assert response.json()["results"] == [
        {
            "display_name": "Vinhomes Ocean Park, Gia Lâm, Hà Nội, Việt Nam",
            "lat": 20.9955,
            "lng": 105.9455,
        }
    ]


def test_admin_delete_soft_deletes_business(monkeypatch):
    business = SimpleNamespace(deleted_at=None, status="approved")

    class FakeSession:
        committed = False

        async def scalar(self, _statement):
            return business

        async def commit(self):
            self.committed = True

    session = FakeSession()

    async def admin_override():
        return SimpleNamespace(role="admin", is_active=True)

    async def session_override():
        return session

    monkeypatch.setitem(app.dependency_overrides, get_admin_user, admin_override)
    monkeypatch.setitem(app.dependency_overrides, get_session, session_override)

    response = client.delete(
        "/api/v1/admin/businesses/00000000-0000-0000-0000-000000000001"
    )

    assert response.status_code == 204
    assert business.deleted_at is not None
    assert business.status == "hidden"
    assert session.committed


def test_admin_can_add_many_ocr_vocabulary_terms(monkeypatch):
    class FakeSession:
        terms = []

        async def scalars(self, _statement):
            return self.terms

        def add_all(self, terms):
            for term in terms:
                term.id = uuid.uuid4()
                self.terms.append(term)

        async def commit(self):
            return None

    session = FakeSession()
    monkeypatch.setitem(
        app.dependency_overrides,
        get_admin_user,
        lambda: SimpleNamespace(role="admin", is_active=True),
    )
    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: session)

    response = client.post(
        "/api/v1/admin/ocr-vocabulary",
        json={"terms": ["Bún cá chấm", "bun ca cham", "Gội đầu dưỡng sinh"]},
    )

    assert response.status_code == 201
    assert [term["term"] for term in response.json()] == [
        "Bún cá chấm",
        "Gội đầu dưỡng sinh",
    ]


def test_public_ocr_vocabulary_is_available_for_menu_suggestions(monkeypatch):
    class FakeSession:
        async def scalars(self, _statement):
            return ["Bún cá chấm", "Gỏi cuốn"]

    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())

    response = client.get("/api/v1/ocr-vocabulary")

    assert response.status_code == 200
    assert response.json() == ["Bún cá chấm", "Gỏi cuốn"]


def test_text_correction_uses_configured_ocr_vocabulary(monkeypatch):
    class FakeSession:
        async def scalars(self, _statement):
            return ["Phở gà nấm"]

    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())

    response = client.post("/api/v1/text-correction", json={"text": "Pho ga nam"})

    assert response.status_code == 200
    assert response.json() == {"text": "Phở gà nấm"}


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


def test_public_quality_complaint_creates_pending_admin_suggestion(monkeypatch):
    business = SimpleNamespace(id=uuid.uuid4())

    class FakeSession:
        suggestion = None

        async def scalar(self, _statement):
            return business

        def add(self, suggestion):
            self.suggestion = suggestion
            suggestion.id = uuid.uuid4()
            suggestion.status = "pending"

        async def commit(self):
            return None

        async def refresh(self, _suggestion):
            return None

    session = FakeSession()
    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: session)

    async def parse_complaint(_request, _schema, **_kwargs):
        return (
            public.BusinessQualityComplaintIn(note="Dịch vụ không đúng mô tả"),
            [(b"photo", "evidence.jpg")],
        )

    async def store_images(_uploads):
        return [{"id": "media-id", "image_url": "/api/v1/media/media-id", "sort_order": 0}]

    monkeypatch.setattr(public, "_proposal_request_data", parse_complaint)
    monkeypatch.setattr(public, "_store_proposal_images_async", store_images)

    response = client.post(
        "/api/v1/businesses/sample/quality-complaints",
        json={"note": "Dịch vụ không đúng mô tả"},
    )

    assert response.status_code == 201
    assert response.json()["status"] == "pending"
    assert session.suggestion.kind == "quality_complaint"
    assert session.suggestion.note == "Dịch vụ không đúng mô tả"
    assert session.suggestion.payload["images"][0]["image_url"] == "/api/v1/media/media-id"
    assert session.suggestion.payload["_uploaded_media_ids"] == ["media-id"]


def test_quality_complaint_rejects_more_than_three_images(monkeypatch):
    business = SimpleNamespace(id=uuid.uuid4())

    class FakeSession:
        async def scalar(self, _statement):
            return business

    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())
    files = [
        ("images", (f"evidence-{index}.jpg", b"image", "image/jpeg"))
        for index in range(4)
    ]
    response = client.post(
        "/api/v1/businesses/sample/quality-complaints",
        data={"payload": json.dumps({"note": "Dịch vụ không tốt"})},
        files=files,
    )

    assert response.status_code == 413
    assert response.json()["detail"] == "Chỉ được tải tối đa 3 ảnh."


def test_quality_complaint_rejects_images_larger_than_eight_megabytes(monkeypatch):
    business = SimpleNamespace(id=uuid.uuid4())

    class FakeSession:
        async def scalar(self, _statement):
            return business

    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())
    response = client.post(
        "/api/v1/businesses/sample/quality-complaints",
        data={"payload": json.dumps({"note": "Dịch vụ không tốt"})},
        files=[
            (
                "images",
                (
                    "evidence.jpg",
                    b"x" * (public.MAX_BUSINESS_IMAGE_BYTES + 1),
                    "image/jpeg",
                ),
            )
        ],
    )

    assert response.status_code == 413
    assert response.json()["detail"] == "Mỗi ảnh không được vượt quá 8 MB."


def test_admin_confirmation_of_quality_complaint_hides_business(monkeypatch):
    business = SimpleNamespace(name="Quán mẫu", deleted_at=None, status="approved")
    suggestion = SimpleNamespace(
        id=uuid.uuid4(),
        kind="quality_complaint",
        business_id=uuid.uuid4(),
        business=business,
        payload={"images": []},
        submitter_name=None,
        submitter_contact=None,
        note="Dịch vụ không đạt chất lượng",
        status="pending",
        review_note=None,
        reviewed_by=None,
        reviewed_at=None,
        created_at=datetime.now(timezone.utc),
    )

    class FakeSession:
        async def scalar(self, _statement):
            return suggestion

        async def commit(self):
            return None

    monkeypatch.setitem(
        app.dependency_overrides,
        get_admin_user,
        lambda: SimpleNamespace(id=uuid.uuid4(), role="admin", is_active=True),
    )
    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())

    response = client.patch(
        f"/api/v1/admin/suggestions/{suggestion.id}",
        json={"status": "approved"},
    )

    assert response.status_code == 200
    assert response.json()["kind"] == "quality_complaint"
    assert business.status == "hidden"


def test_admin_approval_of_closed_business_report_hides_business(monkeypatch):
    business = SimpleNamespace(
        name="Quán mẫu",
        deleted_at=None,
        status="approved",
        permanently_closed=False,
        admin_modified=False,
    )
    suggestion = SimpleNamespace(
        id=uuid.uuid4(),
        kind="closed_business",
        business_id=uuid.uuid4(),
        business=business,
        payload={},
        submitter_name=None,
        submitter_contact=None,
        note=None,
        status="pending",
        review_note=None,
        reviewed_by=None,
        reviewed_at=None,
        created_at=datetime.now(timezone.utc),
    )

    class FakeSession:
        async def scalar(self, _statement):
            return suggestion

        async def commit(self):
            return None

    monkeypatch.setitem(
        app.dependency_overrides,
        get_admin_user,
        lambda: SimpleNamespace(id=uuid.uuid4(), role="admin", is_active=True),
    )
    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: FakeSession())

    response = client.patch(
        f"/api/v1/admin/suggestions/{suggestion.id}",
        json={"status": "approved"},
    )

    assert response.status_code == 200
    assert response.json()["kind"] == "closed_business"
    assert business.permanently_closed is True
    assert business.status == "hidden"
    assert business.admin_modified is True
