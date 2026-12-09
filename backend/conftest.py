import json
import time

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.accounts.telegram import sign_init_data
from apps.catalog.models import Attribute, AttributeValue, Category, Product, ProductVariant
from apps.customers.models import Customer
from apps.inventory.models import Inventory

TEST_BOT_TOKEN = "123456:TEST-token-for-unit-tests"


@pytest.fixture(autouse=True)
def _test_settings(settings, tmp_path):
    settings.TELEGRAM_BOT_TOKEN = TEST_BOT_TOKEN
    settings.MEDIA_ROOT = tmp_path / "media"
    settings.ALLOW_DEV_AUTH = False
    settings.MINIAPP_URL = "https://miniapp.example.test"
    cache.clear()
    yield
    cache.clear()


def init_data_for(user_id: int, first_name="Ali", auth_date: int | None = None, **extra) -> str:
    user = {"id": user_id, "first_name": first_name, "last_name": "Valiyev", "username": f"user{user_id}",
            "language_code": "uz"}
    fields = {
        "query_id": "AAHdF6IQAAAAAN0XohDhrOrc",
        "user": json.dumps(user, separators=(",", ":")),
        "auth_date": str(auth_date or int(time.time())),
        **extra,
    }
    return sign_init_data(fields, TEST_BOT_TOKEN)


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def customer_client():
    """Factory: returns (client, customer) authenticated with signed initData."""

    def make(user_id: int = 777000):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"tma {init_data_for(user_id)}")
        client.get("/api/v1/me/")
        return client, Customer.objects.get(telegram_id=user_id)

    return make


@pytest.fixture
def staff_client():
    def make(role: str = Role.SUPERADMIN, username: str | None = None):
        user = User.objects.create_user(username=username or f"{role.lower()}_user", password="Str0ng-pass-123",
                                        role=role)
        client = APIClient()
        client.force_login(user)
        return client, user

    return make


@pytest.fixture
def catalog():
    """A small catalog: one product with two variants of different price/stock."""
    category = Category.objects.create(name="MacBook Pro", slug="macbook-pro")
    ram = Attribute.objects.create(code="ram", name="RAM", sort_order=1, is_filterable=True)
    color = Attribute.objects.create(code="color", name="Rang", kind="COLOR", sort_order=2)
    ram18 = AttributeValue.objects.create(attribute=ram, value="18 GB", sort_order=1)
    ram36 = AttributeValue.objects.create(attribute=ram, value="36 GB", sort_order=2)
    black = AttributeValue.objects.create(attribute=color, value="Space Black", color_hex="#2A2A2C")
    product = Product.objects.create(category=category, name='MacBook Pro 14"', slug="mbp-14", is_featured=True)
    v1 = ProductVariant.objects.create(product=product, sku="MBP14-18", price=20_000_000, is_default=True)
    v1.values.set([ram18, black])
    v2 = ProductVariant.objects.create(product=product, sku="MBP14-36", price=30_000_000, compare_at_price=32_000_000)
    v2.values.set([ram36, black])
    Inventory.objects.create(variant=v1, quantity=5)
    Inventory.objects.create(variant=v2, quantity=1)
    return {"category": category, "product": product, "v1": v1, "v2": v2, "ram18": ram18, "ram36": ram36,
            "black": black, "ram": ram, "color": color}
