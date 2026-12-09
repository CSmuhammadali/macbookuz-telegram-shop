import pytest
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.staff.models import AuditLog
from conftest import init_data_for

pytestmark = pytest.mark.django_db

@pytest.mark.parametrize(
    "role, method, url, expected",
    [
        (Role.OPERATOR, "get", "/api/v1/admin/products/", 200),
        (Role.OPERATOR, "post", "/api/v1/admin/products/", 403),
        (Role.OPERATOR, "get", "/api/v1/admin/staff/", 403),
        (Role.OPERATOR, "get", "/api/v1/admin/audit-logs/", 403),
        (Role.OPERATOR, "put", "/api/v1/admin/settings/", 403),
        (Role.OPERATOR, "get", "/api/v1/admin/settings/", 200),
        (Role.OPERATOR, "get", "/api/v1/admin/orders/", 200),
        (Role.OPERATOR, "post", "/api/v1/admin/banners/", 403),
        (Role.MANAGER, "post", "/api/v1/admin/products/", 201),
        (Role.MANAGER, "get", "/api/v1/admin/staff/", 403),
        (Role.MANAGER, "put", "/api/v1/admin/settings/", 403),
        (Role.SUPERADMIN, "get", "/api/v1/admin/staff/", 200),
        (Role.SUPERADMIN, "put", "/api/v1/admin/settings/", 200),
        (Role.SUPERADMIN, "get", "/api/v1/admin/audit-logs/", 200),
    ],
)
def test_role_matrix(staff_client, catalog, role, method, url, expected):
    client, _ = staff_client(role)
    data = {"name": "Yangi mahsulot", "category": catalog["category"].pk} if "products" in url else {}
    if url.endswith("settings/"):
        data = {"phone": "+998 71 200 00 00"}
    response = getattr(client, method)(url, data, format="json")
    assert response.status_code == expected, response.data


def test_operator_overview_hides_money(staff_client):
    client, _ = staff_client(Role.OPERATOR)
    data = client.get("/api/v1/admin/analytics/overview/").data
    assert data["show_money"] is False
    assert "revenue_total" not in data["totals"]


def test_anonymous_and_customers_cannot_reach_admin(catalog):
    assert APIClient().get("/api/v1/admin/products/").status_code in (401, 403)
    customer = APIClient()
    customer.credentials(HTTP_AUTHORIZATION=f"tma {init_data_for(1)}")
    assert customer.get("/api/v1/admin/products/").status_code in (401, 403)


def test_inactive_staff_loses_access(staff_client):
    client, user = staff_client(Role.MANAGER)
    user.is_active = False
    user.save()
    assert client.get("/api/v1/admin/orders/").status_code in (401, 403)


def test_login_flow_requires_csrf_and_audits():
    User.objects.create_user(username="boss", password="Str0ng-pass-123", role=Role.SUPERADMIN)
    client = APIClient(enforce_csrf_checks=True)
    no_token = client.post("/api/v1/admin/auth/login/", {"username": "boss", "password": "Str0ng-pass-123"},
                           format="json")
    assert no_token.status_code == 403
    client.get("/api/v1/admin/auth/csrf/")
    token = client.cookies["mbz_csrftoken"].value
    bad = client.post("/api/v1/admin/auth/login/", {"username": "boss", "password": "nope"}, format="json",
                      HTTP_X_CSRFTOKEN=token)
    assert bad.status_code == 401
    good = client.post("/api/v1/admin/auth/login/", {"username": "boss", "password": "Str0ng-pass-123"},
                       format="json", HTTP_X_CSRFTOKEN=token)
    assert good.status_code == 200
    assert "staff.manage" in good.data["permissions"]
    assert client.get("/api/v1/admin/auth/me/").data["username"] == "boss"
    assert AuditLog.objects.filter(action="auth.login").count() == 1
    assert AuditLog.objects.filter(action="auth.login_failed").count() == 1
    # Mutations need the CSRF header too once logged in.
    token = client.cookies["mbz_csrftoken"].value
    assert client.post("/api/v1/admin/auth/logout/").status_code == 403
    assert client.post("/api/v1/admin/auth/logout/", HTTP_X_CSRFTOKEN=token).status_code == 200


def test_staff_management_rules(staff_client):
    client, me = staff_client(Role.SUPERADMIN, "root")
    created = client.post(
        "/api/v1/admin/staff/",
        {"username": "operator1", "password": "An0ther-strong-pass", "role": "OPERATOR", "first_name": "Olim"},
        format="json",
    )
    assert created.status_code == 201
    assert "password" not in created.data
    weak = client.post("/api/v1/admin/staff/", {"username": "x", "password": "123", "role": "OPERATOR"}, format="json")
    assert weak.status_code == 400
    assert client.patch(f"/api/v1/admin/staff/{me.pk}/", {"role": "OPERATOR"}, format="json").status_code == 400
    assert client.patch(f"/api/v1/admin/staff/{me.pk}/", {"is_active": False}, format="json").status_code == 400
    assert AuditLog.objects.filter(action="staff.created").exists()


def test_last_superadmin_is_protected():
    from apps.core.exceptions import ServiceError
    from apps.staff.admin_api import _ensure_superadmin_remains

    only = User.objects.create_user(username="root", password="Str0ng-pass-123", role=Role.SUPERADMIN)
    with pytest.raises(ServiceError) as exc:
        _ensure_superadmin_remains(only, Role.MANAGER, True)
    assert exc.value.code == "last_superadmin"
    User.objects.create_user(username="root2", password="Str0ng-pass-123", role=Role.SUPERADMIN)
    _ensure_superadmin_remains(only, Role.MANAGER, True)
