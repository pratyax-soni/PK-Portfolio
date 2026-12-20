"""One HTTP client with timeouts and retry/backoff for every outside call (Google, AI providers, Brevo, Telegram)."""

from __future__ import annotations

import logging
import random
import time
from typing import Any

import httpx

log = logging.getLogger("lead_engine.http")

USER_AGENT = "PKSolutionsLeadResearch/0.1 (+business research; respects robots.txt)"
RETRY_STATUS = {429, 500, 502, 503, 504}


def client(timeout: float = 20.0) -> httpx.Client:
    return httpx.Client(timeout=timeout, headers={"user-agent": USER_AGENT}, follow_redirects=True)


def request(method: str, url: str, *, attempts: int = 4, base_delay: float = 1.0, timeout: float = 20.0, **kw: Any) -> httpx.Response:
    """Send a request, retrying network errors and 429/5xx with exponential backoff and jitter.

    Honours Retry-After (seconds) up to 60 s. Returns the last response; raises the last network error.
    """
    last_exc: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            with client(timeout) as c:
                res = c.request(method, url, **kw)
            if res.status_code not in RETRY_STATUS or attempt == attempts:
                return res
            wait = res.headers.get("retry-after")
            delay = min(60.0, float(wait)) if wait and wait.isdigit() else base_delay * 2 ** (attempt - 1)
        except (httpx.TransportError, httpx.TimeoutException) as exc:
            last_exc = exc
            if attempt == attempts:
                raise
            delay = base_delay * 2 ** (attempt - 1)
        delay += random.uniform(0, delay / 2)
        log.info("retrying %s %s in %.1fs (attempt %d)", method, url.split("?")[0], delay, attempt)
        time.sleep(delay)
    raise last_exc or RuntimeError("request failed")
