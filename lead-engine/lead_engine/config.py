"""Settings from environment variables (and a local .env file). Nothing secret has a default.

Every cap has a safe default, so a missing setting makes the engine do less, never more.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from datetime import timedelta, timezone, tzinfo
from pathlib import Path


def _load_dotenv(path: Path) -> None:
    """Minimal .env reader: KEY=value lines, # comments. Real environment variables win."""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key.strip(), value)


def _list(name: str, default: str = "") -> list[str]:
    return [x.strip() for x in os.environ.get(name, default).split(",") if x.strip()]


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


def _float(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


def _tz(name: str) -> tzinfo:
    try:
        from zoneinfo import ZoneInfo

        return ZoneInfo(name)
    except Exception:  # Windows without the tzdata package: fall back to India time.
        return timezone(timedelta(hours=5, minutes=30), "IST")


@dataclass(frozen=True)
class Settings:
    database_url: str
    # Review page and links in emails / Telegram.
    public_url: str
    review_password: str
    secret_key: str
    # Google
    google_places_key: str
    pagespeed_key: str
    target_cities: list[str]
    target_categories: list[str]
    max_daily_places_calls: int
    # RSS / JSON feeds
    feeds: list[str]
    feed_keywords: list[str]
    # AI
    llm_provider: str
    llm_model: str
    llm_api_key: str
    llm_input_usd_per_m: float
    llm_output_usd_per_m: float
    max_daily_llm_usd: float
    # Approval
    min_fit_score: int
    digest_size: int
    telegram_bot_token: str
    telegram_chat_id: str
    # Sending
    brevo_api_key: str
    outreach_from_email: str
    outreach_from_name: str
    outreach_postal_address: str
    max_daily_emails: int
    business_tz: tzinfo
    business_hours: tuple[int, int]
    business_days: list[int] = field(default_factory=lambda: [0, 1, 2, 3, 4])  # Mon–Fri
    followup_days: tuple[int, int] = (3, 7)
    # Replies (IMAP) and the Brevo webhook
    imap_host: str = ""
    imap_user: str = ""
    imap_password: str = ""
    webhook_token: str = ""
    # Places data may be stored only for a limited time (Google Maps Platform terms); we drop it after this.
    places_retention_days: int = 30

    @property
    def can_send(self) -> bool:
        return bool(self.brevo_api_key and self.outreach_from_email and self.outreach_postal_address and self.secret_key)


APP_DIR = Path(__file__).resolve().parent.parent


def _anchor_sqlite(url: str) -> str:
    """A relative SQLite path means "in the lead-engine folder", whichever folder the command is run from."""
    prefix = "sqlite:///"
    if url.startswith(prefix) and not url.startswith(prefix + "/"):
        path = url[len(prefix):]
        if path and path != ":memory:" and not Path(path).is_absolute():
            return prefix + (APP_DIR / path).as_posix()
    return url


def load_settings(env_file: str | Path | None = None) -> Settings:
    _load_dotenv(Path(env_file) if env_file else Path(__file__).resolve().parent.parent / ".env")
    start, end = (_list("BUSINESS_HOURS", "10,17") + ["10", "17"])[:2]
    return Settings(
        database_url=_anchor_sqlite(os.environ.get("DATABASE_URL", "sqlite:///lead_engine.db")),
        public_url=os.environ.get("PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/"),
        review_password=os.environ.get("REVIEW_PASSWORD", ""),
        secret_key=os.environ.get("SECRET_KEY", ""),
        google_places_key=os.environ.get("GOOGLE_PLACES_API_KEY", ""),
        pagespeed_key=os.environ.get("PAGESPEED_API_KEY", ""),
        target_cities=_list("TARGET_CITIES", "Indore"),
        target_categories=_list("TARGET_CATEGORIES", "clinic,coaching institute,wholesale distributor"),
        max_daily_places_calls=_int("MAX_DAILY_PLACES_CALLS", 20),
        feeds=_list("FEEDS"),
        feed_keywords=_list(
            "FEED_KEYWORDS", "automate,WhatsApp bot,invoice extraction,custom dashboard,legacy .NET"
        ),
        llm_provider=os.environ.get("LLM_PROVIDER", "gemini").lower(),
        llm_model=os.environ.get("LLM_MODEL", "gemini-3.5-flash-lite"),
        llm_api_key=os.environ.get("LLM_API_KEY", ""),
        # Your provider's price per million tokens. Check their pricing page; the cap uses these numbers.
        llm_input_usd_per_m=_float("LLM_INPUT_USD_PER_M", 0.5),
        llm_output_usd_per_m=_float("LLM_OUTPUT_USD_PER_M", 2.0),
        max_daily_llm_usd=_float("MAX_DAILY_LLM_USD", 1.0),
        min_fit_score=_int("MIN_FIT_SCORE", 7),
        digest_size=_int("DIGEST_SIZE", 10),
        telegram_bot_token=os.environ.get("TELEGRAM_BOT_TOKEN", ""),
        telegram_chat_id=os.environ.get("TELEGRAM_CHAT_ID", ""),
        brevo_api_key=os.environ.get("BREVO_API_KEY", ""),
        outreach_from_email=os.environ.get("OUTREACH_FROM_EMAIL", ""),
        outreach_from_name=os.environ.get("OUTREACH_FROM_NAME", "PK Solutions"),
        outreach_postal_address=os.environ.get("OUTREACH_POSTAL_ADDRESS", ""),
        max_daily_emails=_int("MAX_DAILY_EMAILS", 20),
        business_tz=_tz(os.environ.get("BUSINESS_TZ", "Asia/Kolkata")),
        business_hours=(int(start), int(end)),
        imap_host=os.environ.get("IMAP_HOST", ""),
        imap_user=os.environ.get("IMAP_USER", ""),
        imap_password=os.environ.get("IMAP_PASSWORD", ""),
        webhook_token=os.environ.get("WEBHOOK_TOKEN", ""),
    )
