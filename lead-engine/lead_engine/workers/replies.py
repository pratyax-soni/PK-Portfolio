"""Reply checker: reads new messages in the outreach inbox (IMAP, read-only) and stops the sequence of any lead that
wrote back. Brevo's transactional webhook reports bounces and spam, not replies, so this is how replies are caught.

Uses IMAP_HOST / IMAP_USER / IMAP_PASSWORD (an app password for the outreach mailbox). Messages are only looked at
(BODY.PEEK of the From header), never marked read, moved or deleted.
"""

from __future__ import annotations

import email.utils
import imaplib
import logging
from collections.abc import Callable
from datetime import datetime, timedelta, timezone

from ..config import Settings
from ..db import Database
from .sender import mark_replied

log = logging.getLogger("lead_engine.replies")


def senders_since(settings: Settings, since: datetime) -> list[str]:
    box = imaplib.IMAP4_SSL(settings.imap_host, timeout=30)
    try:
        box.login(settings.imap_user, settings.imap_password)
        box.select("INBOX", readonly=True)
        _, data = box.search(None, "SINCE", since.strftime("%d-%b-%Y"))
        out: list[str] = []
        for num in (data[0] or b"").split()[-500:]:
            _, msg = box.fetch(num, "(BODY.PEEK[HEADER.FIELDS (FROM)])")
            raw = b"".join(part[1] for part in msg if isinstance(part, tuple)).decode(errors="replace")
            addr = email.utils.parseaddr(raw.split(":", 1)[-1].strip())[1].lower()
            if addr:
                out.append(addr)
        return out
    finally:
        try:
            box.logout()
        except Exception:
            pass


def check_replies(db: Database, settings: Settings, alert: Callable[[str], None] | None = None, days: int = 14) -> int:
    if not (settings.imap_host and settings.imap_user and settings.imap_password):
        return 0
    found = 0
    for addr in set(senders_since(settings, datetime.now(timezone.utc) - timedelta(days=days))):
        if mark_replied(db, addr, alert):
            found += 1
    return found
