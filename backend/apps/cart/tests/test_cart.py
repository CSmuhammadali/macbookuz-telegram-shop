import pytest

pytestmark = pytest.mark.django_db


def test_add_merge_update_remove(customer_client, catalog):
    client, _ = customer_client()
    v1 = catalog["v1"].pk
    response = client.post("/api/v1/cart/items/", {"variant_id": v1, "quantity": 1}, format="json")
    assert response.status_code == 201
    response = client.post("/api/v1/cart/items/", {"variant_id": v1, "quantity": 2}, format="json")
    cart = response.data
    assert len(cart["items"]) == 1
    assert cart["items"][0]["quantity"] == 3
    assert cart["subtotal"] == 60_000_000
    assert cart["count"] == 3
    assert cart["items"][0]["variant"]["label"] == "18 GB · Space Black"

    item_id = cart["items"][0]["id"]
    response = client.patch(f"/api/v1/cart/items/{item_id}/", {"quantity": 1}, format="json")
    assert response.data["subtotal"] == 20_000_000
    response = client.delete(f"/api/v1/cart/items/{item_id}/")
    assert response.data["items"] == []


def test_cannot_exceed_stock_or_add_unavailable(customer_client, catalog):
    client, _ = customer_client()
    response = client.post("/api/v1/cart/items/", {"variant_id": catalog["v2"].pk, "quantity": 2}, format="json")
    assert response.status_code == 400
    assert response.data["error"]["code"] == "insufficient_stock"
    assert response.data["error"]["details"]["available"] == 1

    catalog["v1"].is_active = False
    catalog["v1"].save()
    response = client.post("/api/v1/cart/items/", {"variant_id": catalog["v1"].pk}, format="json")
    assert response.data["error"]["code"] == "variant_unavailable"
    response = client.post("/api/v1/cart/items/", {"variant_id": 999999}, format="json")
    assert response.status_code == 404


def test_quantity_limit_per_item(customer_client, catalog):
    from apps.core.models import StoreSettings

    store = StoreSettings.load()
    store.max_quantity_per_item = 2
    store.save()
    client, _ = customer_client()
    response = client.post("/api/v1/cart/items/", {"variant_id": catalog["v1"].pk, "quantity": 3}, format="json")
    assert response.data["error"]["code"] == "quantity_limit"


def test_cart_flags_items_whose_stock_dropped(customer_client, catalog):
    client, _ = customer_client()
    client.post("/api/v1/cart/items/", {"variant_id": catalog["v1"].pk, "quantity": 3}, format="json")
    catalog["v1"].inventory.quantity = 2
    catalog["v1"].inventory.save()
    cart = client.get("/api/v1/cart/").data
    assert cart["has_problems"] is True
    assert cart["items"][0]["problem"] == "insufficient_stock"
    assert cart["subtotal"] == 0


def test_customers_cannot_touch_each_others_items(customer_client, catalog):
    alice, _ = customer_client(1)
    bob, _ = customer_client(2)
    item_id = alice.post("/api/v1/cart/items/", {"variant_id": catalog["v1"].pk}, format="json").data["items"][0]["id"]
    assert bob.patch(f"/api/v1/cart/items/{item_id}/", {"quantity": 2}, format="json").status_code == 404
    assert bob.delete(f"/api/v1/cart/items/{item_id}/").status_code == 404
    assert len(alice.get("/api/v1/cart/").data["items"]) == 1


def test_cart_requires_telegram_auth(api):
    assert api.get("/api/v1/cart/").status_code in (401, 403)
