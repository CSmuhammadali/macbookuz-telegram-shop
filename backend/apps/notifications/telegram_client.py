from dataclasses import dataclass

import httpx
from django.conf import settings


@dataclass
class SendResult:
    ok: bool
    retryable: bool = False
    retry_after: int | None = None
    error: str = ""


def send_message(chat_id: str, text: str, reply_markup: dict | None = None, timeout: float = 10.0) -> SendResult:
    token = settings.TELEGRAM_BOT_TOKEN
    if not token:
        return SendResult(ok=False, retryable=False, error="TELEGRAM_BOT_TOKEN is not configured")
    payload = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    if reply_markup:
        payload["reply_markup"] = reply_markup
    url = f"{settings.TELEGRAM_API_BASE}/bot{token}/sendMessage"
    try:
        response = httpx.post(url, json=payload, timeout=timeout)
    except httpx.HTTPError as exc:
        return SendResult(ok=False, retryable=True, error=f"network: {exc.__class__.__name__}")

    try:
        body = response.json()
    except ValueError:
        body = {}
    if response.status_code == 200 and body.get("ok"):
        return SendResult(ok=True)
    description = str(body.get("description", response.text))[:300]
    if response.status_code == 429:
        retry_after = int(body.get("parameters", {}).get("retry_after", 5))
        return SendResult(ok=False, retryable=True, retry_after=retry_after, error=description)
    if response.status_code >= 500:
        return SendResult(ok=False, retryable=True, error=description)
    # 400/403: chat not found, bot blocked by user, bad markup — retrying will not help.
    return SendResult(ok=False, retryable=False, error=description)
