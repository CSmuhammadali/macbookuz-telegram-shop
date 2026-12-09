import json
import time
from urllib.parse import parse_qsl, urlencode

import pytest
from rest_framework.test import APIClient

from apps.accounts.telegram import InitDataError, parse_user, validate_init_data
from apps.customers.models import Customer
from conftest import TEST_BOT_TOKEN, init_data_for

pytestmark = pytest.mark.django_db


def test_valid_init_data_creates_customer_from_signed_payload():
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"tma {init_data_for(4242, first_name='Aziz')}")
    response = client.get("/api/v1/me/")
    assert response.status_code == 200
    assert response.data["telegram_id"] == 4242
    customer = Customer.objects.get(telegram_id=4242)
    assert customer.first_name == "Aziz"


def test_tampered_user_is_rejected():
    raw = init_data_for(4242)
    fields = dict(parse_qsl(raw))
    user = json.loads(fields["user"])
    user["id"] = 9999  # attacker swaps the user id but keeps the hash
    fields["user"] = json.dumps(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"tma {urlencode(fields)}")
    response = client.get("/api/v1/me/")
    assert response.status_code == 401
    assert not Customer.objects.filter(telegram_id=9999).exists()


def test_signature_from_other_bot_is_rejected():
    from apps.accounts.telegram import sign_init_data

    fields = {"user": json.dumps({"id": 1, "first_name": "X"}), "auth_date": str(int(time.time()))}
    forged = sign_init_data(fields, "999:another-bot-token")
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"tma {forged}")
    assert client.get("/api/v1/me/").status_code == 401


def test_expired_init_data_is_rejected(settings):
    settings.TELEGRAM_INIT_DATA_MAX_AGE = 3600
    old = init_data_for(4242, auth_date=int(time.time()) - 7200)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"tma {old}")
    assert client.get("/api/v1/me/").status_code == 401


def test_missing_credentials_are_rejected():
    response = APIClient().get("/api/v1/me/")
    assert response.status_code in (401, 403)
    assert response.data["error"]["code"] in ("not_authenticated", "permission_denied")


def test_dev_auth_is_refused_unless_enabled(settings):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION="dev 1")
    assert client.get("/api/v1/me/").status_code == 401
    settings.DEBUG = True
    settings.ALLOW_DEV_AUTH = True
    assert client.get("/api/v1/me/").status_code == 200


def test_blocked_customer_is_denied(customer_client):
    client, customer = customer_client(5151)
    customer.is_blocked = True
    customer.save()
    assert client.get("/api/v1/me/").status_code == 403


def test_validator_unit_rules():
    good = init_data_for(1)
    data = validate_init_data(good, TEST_BOT_TOKEN, 3600)
    assert parse_user(data).id == 1
    with pytest.raises(InitDataError):
        validate_init_data(good + "&extra=1", TEST_BOT_TOKEN, 3600)
    with pytest.raises(InitDataError):
        validate_init_data("", TEST_BOT_TOKEN, 3600)
    with pytest.raises(InitDataError):
        validate_init_data(good, "", 3600)


def test_customer_can_update_profile_with_normalized_phone(customer_client):
    client, customer = customer_client()
    response = client.patch("/api/v1/me/", {"phone": "90 123 45 67", "full_name": "Ali Valiyev"}, format="json")
    assert response.status_code == 200
    assert response.data["phone"] == "+998901234567"
    response = client.patch("/api/v1/me/", {"phone": "12"}, format="json")
    assert response.status_code == 400
