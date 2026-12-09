import pytest

from config import Config
from handlers.common import build_router
from keyboards.main import main_menu, open_store_inline, support_inline
from services import texts


def test_welcome_escapes_user_name():
    text = texts.welcome("<b>Hacker</b>", "MACBOOKUZ")
    assert "<b>Hacker</b>" not in text
    assert "&lt;b&gt;Hacker" in text


def test_support_text_uses_only_configured_fields():
    text = texts.support({"phone": "+998 90 000 00 00", "support_username": "macbookuz_support"}, "MACBOOKUZ")
    assert "+998 90 000 00 00" in text and "@macbookuz_support" in text
    assert "Manzil" not in text
    empty = texts.support({}, "MACBOOKUZ")
    assert "menejerlarimiz" in empty


def test_keyboards_open_the_mini_app():
    inline = open_store_inline("https://shop.example.uz", "/orders")
    assert inline.inline_keyboard[0][0].web_app.url == "https://shop.example.uz/orders"
    menu = main_menu("https://shop.example.uz")
    assert menu.keyboard[0][0].web_app.url == "https://shop.example.uz"
    assert support_inline("") is None
    assert support_inline("abc").inline_keyboard[0][0].url == "https://t.me/abc"


def test_router_builds():
    config = Config(token="1:x", miniapp_url="https://shop.example.uz", backend_url="http://b", store_name="M")
    router = build_router(config, store=None)
    assert router.name == "common"


def test_config_requires_https(monkeypatch):
    from config import load_config

    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "1:x")
    monkeypatch.setenv("MINIAPP_URL", "http://insecure")
    with pytest.raises(SystemExit):
        load_config()
