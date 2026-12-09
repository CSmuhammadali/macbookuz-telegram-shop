"""Reads public store information from the backend (cached briefly)."""

import logging
import time

import httpx

logger = logging.getLogger(__name__)
_CACHE_SECONDS = 120


class StoreInfo:
    def __init__(self, backend_url: str):
        self._url = f"{backend_url}/api/v1/store/"
        self._cached: dict | None = None
        self._fetched_at = 0.0

    async def get(self) -> dict:
        if self._cached is not None and time.monotonic() - self._fetched_at < _CACHE_SECONDS:
            return self._cached
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(self._url)
                response.raise_for_status()
                self._cached = response.json()
                self._fetched_at = time.monotonic()
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Could not load store info: %s", exc)
            return self._cached or {}
        return self._cached
