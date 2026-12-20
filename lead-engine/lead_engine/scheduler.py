"""Background jobs (APScheduler), all in business time (BUSINESS_TZ):

  collect      daily 08:00     Google Places (if a key is set) + RSS feeds
  enrich       every 30 min    research new leads until the day's AI budget is used
  digest       daily 09:00     Telegram list of the best leads waiting for approval
  buttons      every minute    Telegram Approve / Skip presses
  send         every 7 min     due emails (business hours only, under the daily cap)
  replies      every 5 min     inbox check; a reply cancels that lead's follow-ups
  purge        daily 03:00     drop Google Places details older than PLACES_RETENTION_DAYS
"""

from __future__ import annotations

import logging
from datetime import timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import update

from .approval import telegram
from .collectors import google_places, rss_monitor
from .config import Settings
from .db import Database
from .models import Lead, LeadSource, utcnow
from .workers import enricher, replies, sender

log = logging.getLogger("lead_engine.scheduler")


def purge_places_data(db: Database, settings: Settings) -> int:
    """Google's terms let us keep the place ID, not the rest, beyond the retention window."""
    cutoff = utcnow() - timedelta(days=settings.places_retention_days)
    with db.session() as s:
        res = s.execute(
            update(Lead)
            .where(Lead.source == LeadSource.google_maps, Lead.created_at < cutoff, Lead.raw_payload_json.is_not(None))
            .values(raw_payload_json=None, rating=None, review_count=None, phone=None, phone_key=None)
        )
        return res.rowcount or 0


def _safe(name: str, fn):
    def run():
        try:
            out = fn()
            log.info("%s: %s", name, out)
        except Exception:
            log.exception("%s failed", name)

    return run


def build(db: Database, settings: Settings) -> BackgroundScheduler:
    alert = lambda text: telegram.send_alert(settings, text)  # noqa: E731
    tz = settings.business_tz
    sch = BackgroundScheduler(timezone=tz, job_defaults={"coalesce": True, "max_instances": 1, "misfire_grace_time": 300})

    def collect():
        out = {}
        if settings.google_places_key:
            out["places"] = google_places.collect(db, settings)
        if settings.feeds:
            out["rss"] = rss_monitor.collect(db, settings)
        return out

    sch.add_job(_safe("collect", collect), "cron", hour=8, minute=0, id="collect")
    sch.add_job(_safe("enrich", lambda: enricher.enrich_batch(db, settings)), "interval", minutes=30, id="enrich")
    sch.add_job(_safe("digest", lambda: telegram.send_digest(db, settings)), "cron", hour=9, minute=0, id="digest")
    sch.add_job(_safe("buttons", lambda: telegram.poll_buttons(db, settings)), "interval", minutes=1, id="buttons")
    if settings.can_send:
        sch.add_job(_safe("send", lambda: sender.send_due(db, settings)), "interval", minutes=7, id="send")
    else:
        log.warning("Sending is OFF: set BREVO_API_KEY, OUTREACH_FROM_EMAIL, OUTREACH_POSTAL_ADDRESS and SECRET_KEY.")
    sch.add_job(_safe("replies", lambda: replies.check_replies(db, settings, alert)), "interval", minutes=5, id="replies")
    sch.add_job(_safe("purge", lambda: purge_places_data(db, settings)), "cron", hour=3, minute=0, id="purge")
    return sch
