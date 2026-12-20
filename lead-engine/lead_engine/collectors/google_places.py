"""Google Places API (New) Text Search: businesses by category and city.

Needs GOOGLE_PLACES_API_KEY (a Google Cloud project with billing on; there is a monthly free allowance). Every call is
counted against MAX_DAILY_PLACES_CALLS first. Only the fields we use are requested (the field mask also sets the price).
Place details are kept at most PLACES_RETENTION_DAYS (see purge_places_data); the place ID may be kept.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field

from ..budget import reserve_places_call
from ..config import Settings
from ..db import Database
from ..dedupe import fill_keys, find_duplicate, normalise_domain
from ..http import request
from ..models import Lead, LeadSource

log = logging.getLogger("lead_engine.places")

URL = "https://places.googleapis.com/v1/places:searchText"
FIELDS = ",".join(
    f"places.{f}"
    for f in ("id", "displayName", "formattedAddress", "websiteUri", "nationalPhoneNumber", "rating", "userRatingCount", "primaryTypeDisplayName", "businessStatus")
)


@dataclass
class CollectResult:
    calls: int = 0
    added: int = 0
    duplicates: int = 0
    stopped_by_cap: bool = False
    errors: list[str] = field(default_factory=list)


def signals_for(place: dict) -> list[str]:
    """Reasons a business might want our help. Website speed is checked later, by the enricher."""
    out: list[str] = []
    if (place.get("rating") or 0) >= 4.0 and (place.get("userRatingCount") or 0) >= 30:
        out.append("well_reviewed")
    if not place.get("websiteUri"):
        out.append("no_website")
    elif normalise_domain(place.get("websiteUri")) is None:
        out.append("social_page_only")
    return out


def collect(db: Database, settings: Settings, cities: list[str] | None = None, categories: list[str] | None = None) -> CollectResult:
    r = CollectResult()
    if not settings.google_places_key:
        r.errors.append("GOOGLE_PLACES_API_KEY is not set")
        return r
    for city in cities or settings.target_cities:
        for category in categories or settings.target_categories:
            with db.session() as s:
                if not reserve_places_call(s, settings):
                    r.stopped_by_cap = True
                    return r
            r.calls += 1
            try:
                res = request(
                    "POST",
                    URL,
                    json={"textQuery": f"{category} in {city}", "pageSize": 20},
                    headers={"X-Goog-Api-Key": settings.google_places_key, "X-Goog-FieldMask": FIELDS},
                )
            except Exception as exc:  # network failure after retries
                r.errors.append(f"{category} / {city}: {exc}")
                continue
            if res.status_code != 200:
                r.errors.append(f"{category} / {city}: HTTP {res.status_code} {res.text[:200]}")
                continue
            for place in res.json().get("places", []):
                if place.get("businessStatus") not in (None, "OPERATIONAL"):
                    continue
                added = save_place(db, place, city=city, category=category)
                r.added += added
                r.duplicates += 0 if added else 1
    return r


def save_place(db: Database, place: dict, *, city: str, category: str) -> int:
    """Insert one place unless it is already known. Returns 1 if added."""
    with db.session() as s:
        if find_duplicate(s, place_id=place.get("id"), website=place.get("websiteUri"), phone=place.get("nationalPhoneNumber")):
            return 0
        lead = Lead(
            source=LeadSource.google_maps,
            business_name=(place.get("displayName") or {}).get("text") or "Unknown",
            category=(place.get("primaryTypeDisplayName") or {}).get("text") or category,
            city=city,
            website_url=place.get("websiteUri"),
            phone=place.get("nationalPhoneNumber"),
            rating=place.get("rating"),
            review_count=place.get("userRatingCount"),
            raw_payload_json=place,
            place_id=place.get("id"),
            signals_json=signals_for(place),
        )
        s.add(fill_keys(lead))
        return 1
