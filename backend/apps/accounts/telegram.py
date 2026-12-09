"""Telegram Mini App ``initData`` verification.

Implements the official procedure:
https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app

secret_key = HMAC_SHA256(key="WebAppData", msg=bot_token)
hash       = hex(HMAC_SHA256(key=secret_key, msg=data_check_string))
where data_check_string is every received field except ``hash``, formatted
``key=value``, sorted by key and joined with ``\\n``.
"""

import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from urllib.parse import parse_qsl


class InitDataError(Exception):
    pass


@dataclass(frozen=True)
class TelegramUser:
    id: int
    first_name: str
    last_name: str
    username: str
    language_code: str
    photo_url: str
    is_premium: bool


def validate_init_data(init_data: str, bot_token: str, max_age_seconds: int, now: float | None = None) -> dict:
    if not bot_token:
        raise InitDataError("Bot token is not configured")
    if not init_data or len(init_data) > 4096:
        raise InitDataError("initData is empty or too long")

    try:
        pairs = parse_qsl(init_data, keep_blank_values=True, strict_parsing=True)
    except ValueError as exc:
        raise InitDataError("initData is malformed") from exc

    data = dict(pairs)
    if len(data) != len(pairs):
        raise InitDataError("Duplicate keys in initData")
    received_hash = data.pop("hash", None)
    if not received_hash:
        raise InitDataError("hash is missing")

    data_check_string = "\n".join(f"{key}={data[key]}" for key in sorted(data))
    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received_hash):
        raise InitDataError("hash mismatch")

    try:
        auth_date = int(data.get("auth_date", "0"))
    except ValueError as exc:
        raise InitDataError("auth_date is invalid") from exc
    current = now if now is not None else time.time()
    if auth_date <= 0 or current - auth_date > max_age_seconds:
        raise InitDataError("initData has expired")
    if auth_date - current > 60:
        raise InitDataError("auth_date is in the future")

    return data


def parse_user(data: dict) -> TelegramUser:
    try:
        raw = json.loads(data["user"])
        user_id = int(raw["id"])
    except (KeyError, ValueError, TypeError) as exc:
        raise InitDataError("user field is missing or invalid") from exc
    return TelegramUser(
        id=user_id,
        first_name=str(raw.get("first_name", ""))[:128],
        last_name=str(raw.get("last_name", ""))[:128],
        username=str(raw.get("username", ""))[:64],
        language_code=str(raw.get("language_code", ""))[:8],
        photo_url=str(raw.get("photo_url", ""))[:500],
        is_premium=bool(raw.get("is_premium", False)),
    )


def sign_init_data(fields: dict, bot_token: str) -> str:
    """Build a correctly signed initData string. Used by tests and dev tooling."""
    from urllib.parse import urlencode

    data_check_string = "\n".join(f"{key}={fields[key]}" for key in sorted(fields))
    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    signature = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
    return urlencode({**fields, "hash": signature})
