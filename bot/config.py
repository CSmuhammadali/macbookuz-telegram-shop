import os
from dataclasses import dataclass
from pathlib import Path


def _load_dotenv() -> None:
    path = Path(__file__).resolve().parent.parent / ".env"
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


@dataclass(frozen=True)
class Config:
    token: str
    miniapp_url: str
    backend_url: str
    store_name: str


def load_config() -> Config:
    _load_dotenv()
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
    if not token:
        raise SystemExit("TELEGRAM_BOT_TOKEN is not set")
    miniapp_url = os.environ.get("MINIAPP_URL", "")
    if not miniapp_url.startswith("https://"):
        raise SystemExit("MINIAPP_URL must be an https:// URL (Telegram only opens Mini Apps over HTTPS)")
    return Config(
        token=token,
        miniapp_url=miniapp_url.rstrip("/"),
        backend_url=os.environ.get("BACKEND_INTERNAL_URL", "http://localhost:8000").rstrip("/"),
        store_name=os.environ.get("STORE_NAME", "MACBOOKUZ"),
    )
