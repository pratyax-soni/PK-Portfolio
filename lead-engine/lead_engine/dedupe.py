"""Duplicate checks: the same business must never become two leads (and get two emails).

A business is the same if any of these match: Google place ID, website domain, or phone number (last 10 digits).
"""

from __future__ import annotations

import re
from urllib.parse import urlsplit

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .models import Lead

# Hosts that many unrelated businesses share; a match on these says nothing.
SHARED_HOSTS = {
    "facebook.com", "instagram.com", "linktr.ee", "wa.me", "google.com", "sites.google.com", "business.site",
    "justdial.com", "indiamart.com", "wixsite.com", "blogspot.com", "wordpress.com", "youtube.com", "x.com", "twitter.com",
}


def normalise_domain(url: str | None) -> str | None:
    if not url:
        return None
    u = url.strip()
    if "://" not in u:
        u = "http://" + u
    host = (urlsplit(u).hostname or "").lower().rstrip(".")
    if host.startswith("www."):
        host = host[4:]
    if not host or "." not in host:
        return None
    if host in SHARED_HOSTS or any(host.endswith("." + s) for s in SHARED_HOSTS):
        return None
    return host


def normalise_phone(phone: str | None) -> str | None:
    digits = re.sub(r"\D", "", phone or "")
    return digits[-10:] if len(digits) >= 10 else None


def find_duplicate(
    s: Session, *, place_id: str | None = None, website: str | None = None, phone: str | None = None, source_url: str | None = None
) -> Lead | None:
    conds = []
    if place_id:
        conds.append(Lead.place_id == place_id)
    if d := normalise_domain(website):
        conds.append(Lead.domain == d)
    if p := normalise_phone(phone):
        conds.append(Lead.phone_key == p)
    if source_url:
        conds.append(Lead.source_url == source_url)
    if not conds:
        return None
    return s.scalars(select(Lead).where(or_(*conds)).limit(1)).first()


def fill_keys(lead: Lead) -> Lead:
    lead.domain = normalise_domain(lead.website_url)
    lead.phone_key = normalise_phone(lead.phone)
    return lead
