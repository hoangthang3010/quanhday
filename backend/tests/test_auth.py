import uuid

from fastapi.testclient import TestClient

from app.core.security import hash_password, verify_password
from app.core.security import get_current_user
from app.db.session import get_session
from app.main import app
from app.models import User
from app.routers import management
from app.schemas.auth import AdminCredentialsIn

client = TestClient(app)


def test_argon2_password_hash_verifies_only_the_original_password():
    password_hash = hash_password("localhub-test-password")
    assert password_hash.startswith("$argon2")
    assert verify_password("localhub-test-password", password_hash)
    assert not verify_password("another-password", password_hash)


def test_admin_login_accepts_email_or_username_identifier():
    assert (
        AdminCredentialsIn(identifier="Admin", password="long-enough-password").identifier
        == "admin"
    )
    assert (
        AdminCredentialsIn(
            identifier="Admin@example.com",
            password="long-enough-password",
        ).identifier
        == "admin@example.com"
    )


def test_auth_routes_validate_credentials_and_protect_management_routes():
    invalid_registration = client.post(
        "/api/v1/auth/register",
        json={"email": "not-an-email", "password": "short"},
    )
    assert invalid_registration.status_code == 422

    unauthenticated_owner = client.get("/api/v1/owner/businesses")
    unauthenticated_admin = client.get("/api/v1/admin/users")
    assert unauthenticated_owner.status_code == 401
    assert unauthenticated_admin.status_code == 401


def test_openapi_exposes_auth_owner_and_admin_routes():
    paths = client.get("/openapi.json").json()["paths"]
    assert "/api/v1/auth/register" in paths
    assert "/api/v1/auth/admin/login" in paths
    assert "/api/v1/auth/refresh" in paths
    assert "/api/v1/auth/me" in paths
    assert "/api/v1/owner/businesses" in paths
    assert "/api/v1/admin/businesses/{business_id}/location" in paths


def test_admin_can_manage_businesses_but_owner_cannot_access_admin_routes(monkeypatch):
    async def list_businesses_override(_session, **_filters):
        return {"items": [], "total": 0, "page": 1, "page_size": 30}

    monkeypatch.setitem(
        app.dependency_overrides,
        get_current_user,
        lambda: User(
            id=uuid.uuid4(), email="owner@example.com", password_hash="hash", role="owner"
        ),
    )
    assert client.get("/api/v1/admin/users").status_code == 403

    monkeypatch.setitem(
        app.dependency_overrides,
        get_current_user,
        lambda: User(
            id=uuid.uuid4(), email="admin@example.com", password_hash="hash", role="admin"
        ),
    )
    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: object())
    monkeypatch.setattr(management, "list_managed_businesses", list_businesses_override)
    assert client.get("/api/v1/owner/businesses").status_code == 200
