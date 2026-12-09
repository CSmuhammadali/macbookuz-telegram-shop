import uuid

import pytest

from apps.accounts.models import Role
from apps.inventory.models import Inventory
from apps.notifications.models import Notification
from apps.orders.models import Order, OrderStatus
from apps.orders.services import create_order
from apps.staff.models import AuditLog

pytestmark = pytest.mark.django_db


@pytest.fixture
def order(customer_client, catalog):
    client, customer = customer_client()
    client.post("/api/v1/cart/items/", {"variant_id": catalog["v1"].pk, "quantity": 2}, format="json")
    order, _ = create_order(customer, customer_name="Ali", phone="+998901234567", delivery_method="PICKUP",
                            idempotency_key=uuid.uuid4())
    return order


def test_happy_path_transitions_notify_and_audit(staff_client, order, django_capture_on_commit_callbacks):
    client, _ = staff_client(Role.OPERATOR)
    for target in ("CONFIRMED", "PROCESSING", "READY", "COMPLETED"):
        with django_capture_on_commit_callbacks(execute=True):
            response = client.post(f"/api/v1/admin/orders/{order.number}/status/", {"status": target}, format="json")
        assert response.status_code == 200, response.data
        assert response.data["status"] == target
    assert response.data["allowed_transitions"] == []
    assert [e["to_status"] for e in response.data["events"]] == ["NEW", "CONFIRMED", "PROCESSING", "READY", "COMPLETED"]
    assert Notification.objects.filter(kind="ORDER_STATUS").count() == 4
    assert AuditLog.objects.filter(action="order.status_changed").count() == 4


def test_invalid_transitions_are_rejected(staff_client, order):
    client, _ = staff_client(Role.MANAGER)
    response = client.post(f"/api/v1/admin/orders/{order.number}/status/", {"status": "COMPLETED"}, format="json")
    assert response.status_code == 409
    assert response.data["error"]["code"] == "invalid_transition"
    client.post(f"/api/v1/admin/orders/{order.number}/status/", {"status": "CANCELLED"}, format="json")
    response = client.post(f"/api/v1/admin/orders/{order.number}/status/", {"status": "CONFIRMED"}, format="json")
    assert response.status_code == 409


def test_cancel_returns_stock_once(staff_client, order, catalog):
    client, _ = staff_client(Role.MANAGER)
    assert Inventory.objects.get(variant=catalog["v1"]).quantity == 3
    response = client.post(
        f"/api/v1/admin/orders/{order.number}/status/",
        {"status": "CANCELLED", "cancel_reason": "Mijoz javob bermadi"},
        format="json",
    )
    assert response.data["cancel_reason"] == "Mijoz javob bermadi"
    assert Inventory.objects.get(variant=catalog["v1"]).quantity == 5
    client.post(f"/api/v1/admin/orders/{order.number}/status/", {"status": "CANCELLED"}, format="json")
    assert Inventory.objects.get(variant=catalog["v1"]).quantity == 5


def test_notes_list_filters_and_counts(staff_client, order):
    client, user = staff_client(Role.OPERATOR)
    response = client.post(f"/api/v1/admin/orders/{order.number}/notes/", {"text": "Ertaga qo'ng'iroq"}, format="json")
    assert response.status_code == 201
    detail = client.get(f"/api/v1/admin/orders/{order.number}/").data
    assert detail["notes"][0]["text"] == "Ertaga qo'ng'iroq"
    assert detail["customer"]["orders_count"] == 1
    assert client.get("/api/v1/admin/orders/?status=NEW").data["count"] == 1
    assert client.get("/api/v1/admin/orders/?status=COMPLETED").data["count"] == 0
    assert client.get("/api/v1/admin/orders/?search=901234").data["count"] == 1
    assert client.get(f"/api/v1/admin/orders/?search={order.number}").data["count"] == 1
    counts = client.get("/api/v1/admin/orders/counts/").data
    assert counts["NEW"] == 1 and counts["ALL"] == 1


def test_status_model_transition_table():
    order = Order(status=OrderStatus.NEW)
    assert order.can_transition_to(OrderStatus.CONFIRMED)
    assert not order.can_transition_to(OrderStatus.READY)
    order.status = OrderStatus.COMPLETED
    assert not order.can_transition_to(OrderStatus.CANCELLED)
