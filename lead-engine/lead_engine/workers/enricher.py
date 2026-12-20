"""Research one lead: read its homepage (only if robots.txt allows), check a few basics, then ask the AI for a fit
score, pain points, one specific observation and a short email draft offering a 2-minute video audit.

Email addresses: only ones the business publishes on its own website (same domain preferred). We never guess
addresses. A lead with no published address still gets a draft, but it can't be sent until someone adds one.

The AI call happens only after budget.reserve_llm() has reserved its worst-case cost under MAX_DAILY_LLM_USD.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

from sqlalchemy import select

from ..budget import reserve_llm, settle_llm
from ..config import Settings
from ..db import Database
from ..http import USER_AGENT, request
from ..llm import LlmError, complete_json
from ..models import Lead, LeadStatus, Suppression

log = logging.getLogger("lead_engine.enricher")

MAX_PAGE_BYTES = 1_500_000
MAX_TEXT_CHARS = 6000
MAX_OUTPUT_TOKENS = 700

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
NOT_EMAILS = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", "example.com", "sentry", "wixpress.com", "domain.com")

SCHEMA = {
    "type": "object",
    "properties": {
        "fit_score": {"type": "integer"},
        "pain_points": {"type": "array", "items": {"type": "string"}},
        "observation": {"type": "string"},
        "subject": {"type": "string"},
        "body": {"type": "string"},
    },
    "required": ["fit_score", "pain_points", "observation", "subject", "body"],
    "additionalProperties": False,
}

SYSTEM = """You research small businesses for PK Solutions, a two-person software studio in India (custom web apps,
business software, automation, AI integration, .NET and PHP modernisation, mobile apps).
Rules:
- Use only the facts given. Never invent numbers, customers, reviews or problems you can't see.
- fit_score 1-10: how likely this business would benefit from and pay for our help. Below 5 if the facts are thin.
- pain_points: up to 3 short, concrete issues seen in the facts (e.g. "no online booking", "site not mobile-friendly").
- observation: ONE specific, polite sentence about something real on their site or listing.
- subject: under 8 words, plain, no hype, no emojis, no "Re:".
- body: exactly 3 short sentences, plain text, no links, no greeting line, no signature: 1) the observation,
  2) one idea that would help, 3) offer a free 2-minute video audit and ask if they'd like it.
  No buzzwords, no pressure, no claims or guarantees."""


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.mailtos: list[str] = []
        self.title = ""
        self.viewport = False
        self._skip = 0
        self._in_title = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style", "noscript", "svg"):
            self._skip += 1
        if tag == "title":
            self._in_title = True
        if tag == "meta" and (a.get("name") or "").lower() == "viewport":
            self.viewport = True
        if tag == "a" and (a.get("href") or "").lower().startswith("mailto:"):
            self.mailtos.append(a["href"][7:].split("?")[0])

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "svg") and self._skip:
            self._skip -= 1
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        elif not self._skip and data.strip():
            self.parts.append(data.strip())


@dataclass
class SiteFacts:
    url: str
    reachable: bool = False
    https: bool = False
    mobile_meta: bool = False
    title: str = ""
    text: str = ""
    emails: list[str] = field(default_factory=list)
    pagespeed_mobile: int | None = None
    blocked_by_robots: bool = False
    error: str = ""


def allowed_by_robots(url: str) -> bool:
    parts = urlsplit(url)
    robots = f"{parts.scheme}://{parts.netloc}/robots.txt"
    try:
        res = request("GET", robots, attempts=2, timeout=10)
    except Exception:
        return True  # no robots.txt reachable: the usual convention is "allowed"
    if res.status_code >= 400:
        return True
    rp = RobotFileParser()
    rp.parse(res.text.splitlines())
    return rp.can_fetch(USER_AGENT, url)


def pick_emails(found: list[str], site_url: str) -> list[str]:
    host = (urlsplit(site_url).hostname or "").lower().removeprefix("www.")
    clean = []
    for e in found:
        e = e.strip().strip(".").lower()
        if not EMAIL_RE.fullmatch(e) or any(x in e for x in NOT_EMAILS) or e in clean:
            continue
        clean.append(e)
    same = [e for e in clean if host and e.endswith("@" + host)]
    return (same or clean)[:3]


def read_site(url: str, settings: Settings) -> SiteFacts:
    if "://" not in url:
        url = "https://" + url
    f = SiteFacts(url=url)
    if not allowed_by_robots(url):
        f.blocked_by_robots = True
        return f
    try:
        res = request("GET", url, attempts=2, timeout=15)
    except Exception as exc:
        f.error = f"could not load: {exc}"
        return f
    f.reachable = res.status_code < 400
    f.https = str(res.url).startswith("https://")
    if not f.reachable or "html" not in res.headers.get("content-type", "html"):
        f.error = f"HTTP {res.status_code}"
        return f
    html = res.content[:MAX_PAGE_BYTES].decode(res.encoding or "utf-8", errors="replace")
    p = _TextExtractor()
    try:
        p.feed(html)
    except Exception:
        pass
    f.title = p.title.strip()[:200]
    f.mobile_meta = p.viewport
    f.text = re.sub(r"\s+", " ", " ".join(p.parts))[:MAX_TEXT_CHARS]
    f.emails = pick_emails(p.mailtos + EMAIL_RE.findall(html), str(res.url))
    if settings.pagespeed_key:
        f.pagespeed_mobile = pagespeed(str(res.url), settings.pagespeed_key)
    return f


def pagespeed(url: str, key: str) -> int | None:
    try:
        res = request(
            "GET",
            "https://www.googleapis.com/pagespeedonline/v5/runPagespeed",
            params={"url": url, "strategy": "mobile", "category": "performance", "key": key},
            timeout=90,
            attempts=2,
        )
        score = res.json()["lighthouseResult"]["categories"]["performance"]["score"]
        return round(score * 100)
    except Exception:
        return None


def facts_prompt(lead: Lead, site: SiteFacts | None) -> str:
    lines = [
        f"Business: {lead.business_name}",
        f"Category: {lead.category or 'unknown'}; city: {lead.city or 'unknown'}",
        f"Google rating: {lead.rating} from {lead.review_count} reviews" if lead.rating else "Google rating: none",
        f"Signals: {', '.join(lead.signals_json or []) or 'none'}",
    ]
    if site is None:
        lines.append("Website: none listed")
    elif site.blocked_by_robots:
        lines.append("Website: exists, but its robots.txt asks not to be read, so nothing is known about it")
    elif not site.reachable:
        lines.append(f"Website: listed but did not load ({site.error})")
    else:
        lines += [
            f"Website: {site.url} (https: {site.https}; mobile viewport tag: {site.mobile_meta}"
            + (f"; PageSpeed mobile score: {site.pagespeed_mobile}" if site.pagespeed_mobile is not None else "")
            + ")",
            f"Page title: {site.title}",
            f"Page text (trimmed): {site.text}",
        ]
    return "\n".join(lines)


def enrich_one(db: Database, settings: Settings, lead_id: int) -> str:
    """Research one lead. Returns a short outcome word for logs: enriched | capped | error | skipped."""
    with db.session() as s:
        lead = s.get(Lead, lead_id)
        if lead is None or lead.status != LeadStatus.new:
            return "skipped"
        website = lead.website_url

    site = read_site(website, settings) if website else None
    if site and site.pagespeed_mobile is not None and site.pagespeed_mobile < 50:
        extra_signal = "slow_site"
    else:
        extra_signal = None

    with db.session() as s:
        lead = s.get(Lead, lead_id)
        if extra_signal:
            lead.signals_json = [*(lead.signals_json or []), extra_signal]
        if site and site.emails and not lead.email:
            suppressed = set(s.scalars(select(Suppression.value)).all())
            lead.email = next((e for e in site.emails if e not in suppressed and "@" + e.split("@")[1] not in suppressed), None)
        prompt = facts_prompt(lead, site)

    # Reserve the worst case first (prompt ~4 chars per token, plus system prompt and full output).
    est_in = (len(prompt) + len(SYSTEM)) // 3 + 50
    with db.session() as s:
        reserved = reserve_llm(s, settings, est_in, MAX_OUTPUT_TOKENS)
    if reserved is None:
        return "capped"

    try:
        out = complete_json(settings, SYSTEM, prompt, SCHEMA, MAX_OUTPUT_TOKENS)
    except (LlmError, Exception) as exc:  # noqa: BLE001 - record any failure on the lead
        with db.session() as s:
            settle_llm(s, settings, reserved, est_in, MAX_OUTPUT_TOKENS)  # usage unknown: keep the worst case
            s.get(Lead, lead_id).enrich_error = str(exc)[:1000]
        return "error"

    with db.session() as s:
        settle_llm(s, settings, reserved, out.input_tokens, out.output_tokens)
        lead = s.get(Lead, lead_id)
        d = out.data
        lead.fit_score = max(1, min(10, int(d.get("fit_score") or 1)))
        lead.pain_points_json = [str(x)[:200] for x in (d.get("pain_points") or [])][:3]
        lead.ai_observation = str(d.get("observation", ""))[:500]
        lead.draft_subject = str(d.get("subject", ""))[:200]
        lead.draft_body = str(d.get("body", ""))[:2000]
        lead.enrich_error = None
        lead.status = LeadStatus.pending_approval if lead.fit_score >= settings.min_fit_score else LeadStatus.enriched
    return "enriched"


def enrich_batch(db: Database, settings: Settings, limit: int = 25) -> dict[str, int]:
    with db.session() as s:
        ids = s.scalars(select(Lead.id).where(Lead.status == LeadStatus.new, Lead.enrich_error.is_(None)).order_by(Lead.id).limit(limit)).all()
    counts: dict[str, int] = {}
    for lead_id in ids:
        outcome = enrich_one(db, settings, lead_id)
        counts[outcome] = counts.get(outcome, 0) + 1
        if outcome == "capped":
            break  # the day's AI budget is used up
    return counts
