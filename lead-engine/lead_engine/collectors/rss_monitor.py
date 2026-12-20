"""Watch RSS / Atom / JSON Feed sources for posts that ask for what we do ("automate", "WhatsApp bot", ...).

A match becomes an rss_trigger lead holding only the post's title, link and the matched words: a person reads it and
decides. These leads never get an email address from the feed, so they are never emailed automatically.
"""

from __future__ import annotations

import logging
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field

from ..config import Settings
from ..db import Database
from ..dedupe import find_duplicate
from ..http import request
from ..models import Lead, LeadSource, LeadStatus

log = logging.getLogger("lead_engine.rss")


@dataclass
class FeedItem:
    title: str
    link: str
    summary: str


@dataclass
class RssResult:
    feeds: int = 0
    matched: int = 0
    added: int = 0
    errors: list[str] = field(default_factory=list)


def _text(el: ET.Element | None) -> str:
    return re.sub(r"<[^>]+>", " ", (el.text or "") if el is not None else "").strip()


def parse_feed(body: str) -> list[FeedItem]:
    body = body.lstrip()
    if body.startswith("{"):
        import json

        data = json.loads(body)
        return [
            FeedItem(i.get("title", ""), i.get("url") or i.get("external_url") or "", i.get("summary") or i.get("content_text") or "")
            for i in data.get("items", [])
        ]
    root = ET.fromstring(body)
    items: list[FeedItem] = []
    for it in root.iter("item"):  # RSS 2.0
        items.append(FeedItem(_text(it.find("title")), _text(it.find("link")), _text(it.find("description"))))
    atom = "{http://www.w3.org/2005/Atom}"
    for it in root.iter(f"{atom}entry"):
        link = it.find(f"{atom}link")
        items.append(FeedItem(_text(it.find(f"{atom}title")), link.get("href", "") if link is not None else "", _text(it.find(f"{atom}summary"))))
    return [i for i in items if i.link]


def match_keywords(item: FeedItem, keywords: list[str]) -> list[str]:
    hay = f"{item.title} {item.summary}".lower()
    return [k for k in keywords if re.search(r"(?<!\w)" + re.escape(k.lower()) + r"(?!\w)", hay)]


def collect(db: Database, settings: Settings) -> RssResult:
    r = RssResult()
    for url in settings.feeds:
        r.feeds += 1
        try:
            res = request("GET", url, timeout=15)
            res.raise_for_status()
            items = parse_feed(res.text)
        except Exception as exc:
            r.errors.append(f"{url}: {exc}")
            continue
        for item in items:
            words = match_keywords(item, settings.feed_keywords)
            if not words:
                continue
            r.matched += 1
            with db.session() as s:
                if find_duplicate(s, source_url=item.link[:1000]):
                    continue
                s.add(
                    Lead(
                        source=LeadSource.rss_trigger,
                        business_name=item.title[:300] or "Feed post",
                        source_url=item.link[:1000],
                        website_url=None,
                        raw_payload_json={"feed": url, "title": item.title, "summary": item.summary[:2000], "link": item.link},
                        signals_json=[f"keyword:{w}" for w in words],
                        # Nothing to research automatically: straight to a person.
                        status=LeadStatus.pending_approval,
                        ai_observation=f"Post mentions: {', '.join(words)}. Read it before replying: {item.link}",
                    )
                )
                r.added += 1
    return r
