"""Web app: the /review page (approve, edit, skip), the public unsubscribe page, the Brevo webhook and /health.

The review pages need REVIEW_PASSWORD (browser sign-in box, any user name). Plain HTML forms: works without
JavaScript, nothing loaded from other sites. Form posts must come from this same site (Origin check).
"""

from __future__ import annotations

import hmac
import secrets
from html import escape
from urllib.parse import parse_qs, quote_plus, urlsplit

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from sqlalchemy import func, select

from ..budget import usage
from ..config import Settings
from ..db import Database
from ..dedupe import fill_keys, find_duplicate
from ..models import Lead, LeadSource, LeadStatus, OutreachSequence
from ..workers.sender import ApprovalError, approve, handle_brevo_event, is_suppressed, skip, stop_lead, unsubscribe
from .telegram import send_alert

TABS = [
    ("pending_approval", "To review"),
    ("enriched", "Low fit"),
    ("new", "Not researched"),
    ("approved", "Scheduled"),
    ("sent", "Sent"),
    ("replied", "Replied"),
    ("skipped", "Skipped"),
    ("bounced", "Bounced"),
]

CSS = """
:root{color-scheme:light dark;--bg:#fafaf9;--ink:#0b0d10;--muted:#565b64;--line:#e1e1dc;--accent:#3550cc;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0b0d10;--ink:#f4f4f2;--muted:#969ba5;--line:#2a2f37;--accent:#7895ff;--card:#14171c}}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--ink)}
main{max-width:72rem;margin:0 auto;padding:1.5rem}a{color:var(--accent)}h1{margin:.2rem 0 1rem}
nav.tabs{display:flex;flex-wrap:wrap;gap:.4rem;margin:1rem 0}nav.tabs a{padding:.35rem .8rem;border:1px solid var(--line);border-radius:999px;text-decoration:none;color:var(--ink)}
nav.tabs a[aria-current]{background:var(--ink);color:var(--bg)}
table{width:100%;border-collapse:collapse}th,td{padding:.6rem .5rem;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{color:var(--muted);font-weight:500}.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:1.25rem;margin:1rem 0}
label{display:block;margin:.8rem 0 .3rem;color:var(--muted)}input,textarea{width:100%;padding:.6rem;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--bg);color:var(--ink)}
textarea{min-height:9rem}button{font:inherit;padding:.55rem 1rem;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer}
button.primary{background:var(--ink);color:var(--bg);border-color:var(--ink)}.row{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}
.muted{color:var(--muted)}.flash{padding:.75rem 1rem;border-left:3px solid var(--accent);background:var(--card)}
.stats{display:flex;flex-wrap:wrap;gap:1.5rem;color:var(--muted)}pre{white-space:pre-wrap;font:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
"""


def page(title: str, body: str) -> HTMLResponse:
    html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>{escape(title)} · Lead engine</title><style>{CSS}</style></head>
<body><main>{body}</main></body></html>"""
    return HTMLResponse(
        html,
        headers={
            "cache-control": "no-store",
            "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer",
        },
    )


def create_app(db: Database, settings: Settings) -> FastAPI:
    app = FastAPI(title="PK Solutions lead engine", docs_url=None, redoc_url=None, openapi_url=None)
    basic = HTTPBasic(auto_error=False)

    def owner(creds: HTTPBasicCredentials | None = Depends(basic)) -> None:
        if not settings.review_password:
            raise HTTPException(503, "Set REVIEW_PASSWORD in .env to use the review page.")
        if creds is None or not hmac.compare_digest(creds.password.encode(), settings.review_password.encode()):
            raise HTTPException(401, "Sign in", headers={"WWW-Authenticate": 'Basic realm="lead engine"'})

    def same_origin(request: Request) -> None:
        origin = request.headers.get("origin") or request.headers.get("referer")
        if origin and urlsplit(origin).netloc != request.headers.get("host"):
            raise HTTPException(403, "Form must be sent from this site.")

    async def form(request: Request) -> dict[str, str]:
        raw = (await request.body()).decode("utf-8", errors="replace")
        return {k: v[0] for k, v in parse_qs(raw, keep_blank_values=True).items()}

    def stats_html() -> str:
        with db.session() as s:
            u = usage(s, settings)
        if u is None:
            return f'<p class="stats"><span>Today: nothing spent yet</span><span>Caps: {settings.max_daily_emails} emails · ${settings.max_daily_llm_usd:.2f} AI · {settings.max_daily_places_calls} Places calls</span></p>'
        return (
            f'<p class="stats"><span>Emails today: {u.emails_sent}/{settings.max_daily_emails}</span>'
            f"<span>AI today: ${float(u.llm_usd):.3f}/${settings.max_daily_llm_usd:.2f}</span>"
            f"<span>Places calls: {u.places_calls}/{settings.max_daily_places_calls}</span></p>"
        )

    @app.get("/health")
    def health() -> dict:
        return {"ok": True}

    @app.get("/", include_in_schema=False)
    def root() -> RedirectResponse:
        return RedirectResponse("/review", 303)

    @app.get("/review", dependencies=[Depends(owner)])
    def review_list(status: str = "pending_approval", msg: str = "") -> HTMLResponse:
        if status not in dict(TABS):
            status = "pending_approval"
        with db.session() as s:
            counts = dict(s.execute(select(Lead.status, func.count()).group_by(Lead.status)).all())
            leads = s.scalars(
                select(Lead).where(Lead.status == LeadStatus(status)).order_by(Lead.fit_score.desc().nullslast(), Lead.id.desc()).limit(200)
            ).all()
        tabs = "".join(
            f'<a href="/review?status={k}"{" aria-current=page" if k == status else ""}>{v} ({counts.get(LeadStatus(k), 0)})</a>'
            for k, v in TABS
        )
        rows = "".join(
            f"<tr><td>{l.fit_score or '–'}</td><td><a href='/review/{l.id}'>{escape(l.business_name)}</a><br>"
            f"<span class=muted>{escape(l.category or '')} · {escape(l.city or '')}</span></td>"
            f"<td>{escape(l.email or '—')}</td><td>{escape(l.ai_observation or l.enrich_error or '')[:160]}</td></tr>"
            for l in leads
        )
        body = f"""<h1>Leads</h1>{stats_html()}
{f'<p class="flash" role="status">{escape(msg)}</p>' if msg else ''}
<p class="muted">Nothing is emailed until you press Approve. Follow-ups on day {settings.followup_days[0]} and {settings.followup_days[1]} stop as soon as they reply.</p>
<nav class="tabs" aria-label="Status">{tabs}</nav>
<p><a href="/review/new">+ Add a lead by hand</a></p>
<table><caption class="muted" style="text-align:left">{len(leads)} shown</caption>
<thead><tr><th scope=col>Fit</th><th scope=col>Business</th><th scope=col>Email</th><th scope=col>Note</th></tr></thead>
<tbody>{rows or '<tr><td colspan=4 class=muted>Nothing here.</td></tr>'}</tbody></table>"""
        return page("Leads", body)

    @app.get("/review/new", dependencies=[Depends(owner)])
    def new_form() -> HTMLResponse:
        return page(
            "Add a lead",
            """<p><a href="/review">← All leads</a></p><h1>Add a lead</h1>
<p class="muted">For enquiries that reached you another way (inbound). It goes straight to "To review".</p>
<form method="post" action="/review/new" class="card">
<label for=n>Business name</label><input id=n name=business_name required maxlength=300>
<label for=e>Email</label><input id=e name=email type=email maxlength=320>
<label for=w>Website</label><input id=w name=website_url maxlength=500>
<label for=p>Phone</label><input id=p name=phone maxlength=40>
<label for=c>City</label><input id=c name=city maxlength=120>
<label for=s>Subject</label><input id=s name=subject maxlength=200>
<label for=b>Message</label><textarea id=b name=body maxlength=4000></textarea>
<div class=row><button class=primary type=submit>Save</button></div></form>""",
        )

    @app.post("/review/new", dependencies=[Depends(owner), Depends(same_origin)])
    async def new_save(request: Request) -> RedirectResponse:
        f = await form(request)
        name = f.get("business_name", "").strip()[:300]
        if not name:
            raise HTTPException(400, "Business name is required.")
        with db.session() as s:
            if dup := find_duplicate(s, website=f.get("website_url"), phone=f.get("phone")):
                return RedirectResponse(f"/review/{dup.id}?msg=Already+in+the+list", 303)
            lead = fill_keys(
                Lead(
                    source=LeadSource.inbound,
                    business_name=name,
                    email=(f.get("email") or "").strip().lower()[:320] or None,
                    website_url=(f.get("website_url") or "").strip()[:500] or None,
                    phone=(f.get("phone") or "").strip()[:40] or None,
                    city=(f.get("city") or "").strip()[:120] or None,
                    draft_subject=(f.get("subject") or "").strip()[:200] or None,
                    draft_body=(f.get("body") or "").strip()[:4000] or None,
                    status=LeadStatus.pending_approval,
                )
            )
            s.add(lead)
            s.flush()
            new_id = lead.id
        return RedirectResponse(f"/review/{new_id}", 303)

    @app.get("/review/{lead_id}", dependencies=[Depends(owner)])
    def review_one(lead_id: int, msg: str = "") -> HTMLResponse:
        with db.session() as s:
            lead = s.get(Lead, lead_id)
            if lead is None:
                raise HTTPException(404, "No such lead.")
            steps = s.scalars(select(OutreachSequence).where(OutreachSequence.lead_id == lead_id).order_by(OutreachSequence.step_number)).all()
            blocked = bool(lead.email) and is_suppressed(s, lead.email)
        tz = settings.business_tz
        step_rows = "".join(
            f"<tr><td>{st.step_number}</td><td>{st.status.value}</td><td>{st.scheduled_for.astimezone(tz):%d %b %H:%M}</td>"
            f"<td>{st.sent_at.astimezone(tz).strftime('%d %b %H:%M') if st.sent_at else '—'}</td><td>{escape(st.error or '')[:120]}</td></tr>"
            for st in steps
        )
        editable = lead.status in (LeadStatus.pending_approval, LeadStatus.enriched)
        facts = [
            ("Status", lead.status.value),
            ("Fit", f"{lead.fit_score}/10" if lead.fit_score else "not scored"),
            ("Category · city", f"{lead.category or '—'} · {lead.city or '—'}"),
            ("Website", lead.website_url or "—"),
            ("Phone", lead.phone or "—"),
            ("Google rating", f"{lead.rating} ({lead.review_count} reviews)" if lead.rating else "—"),
            ("Signals", ", ".join(lead.signals_json or []) or "—"),
            ("Pain points", "; ".join(lead.pain_points_json or []) or "—"),
            ("What the AI saw", lead.ai_observation or "—"),
        ]
        if lead.source_url:
            facts.append(("Post", lead.source_url))
        if lead.enrich_error:
            facts.append(("Research error", lead.enrich_error))
        dl = "".join(f"<tr><th scope=row>{escape(k)}</th><td>{escape(str(v))}</td></tr>" for k, v in facts)
        buttons = (
            '<button class=primary name=action value=approve>Approve and schedule</button>'
            '<button name=action value=save>Save changes</button><button name=action value=skip>Skip</button>'
            if editable
            else ('<button name=action value=stop>Stop all emails to this lead</button>' if lead.status in (LeadStatus.approved, LeadStatus.sent) else "")
        )
        retry = '<button name=action value=retry>Research again</button>' if lead.status == LeadStatus.new or lead.enrich_error else ""
        disabled = "" if editable else " readonly"
        body = f"""<p><a href="/review">← All leads</a></p><h1>{escape(lead.business_name)}</h1>
{f'<p class="flash" role="status">{escape(msg)}</p>' if msg else ''}
{'<p class="flash" role="alert">This address or domain asked not to be emailed.</p>' if blocked else ''}
<table>{dl}</table>
<form method="post" action="/review/{lead.id}" class="card">
<label for=e>Email (only one the business publishes)</label><input id=e name=email type=email value="{escape(lead.email or '')}" maxlength=320{disabled}>
<label for=s>Subject</label><input id=s name=subject value="{escape(lead.draft_subject or '')}" maxlength=200{disabled}>
<label for=b>Message (3 short sentences; greeting, signature, unsubscribe link and address are added)</label>
<textarea id=b name=body maxlength=4000{disabled}>{escape(lead.draft_body or '')}</textarea>
<div class=row>{buttons}{retry}</div></form>
<h2>Emails</h2><table><thead><tr><th scope=col>Step</th><th scope=col>Status</th><th scope=col>Planned</th><th scope=col>Sent</th><th scope=col>Error</th></tr></thead>
<tbody>{step_rows or '<tr><td colspan=5 class=muted>None yet.</td></tr>'}</tbody></table>"""
        return page(lead.business_name, body)

    @app.post("/review/{lead_id}", dependencies=[Depends(owner), Depends(same_origin)])
    async def review_action(lead_id: int, request: Request) -> RedirectResponse:
        f = await form(request)
        action = f.get("action", "")
        msg = ""
        if action in ("save", "approve"):
            with db.session() as s:
                lead = s.get(Lead, lead_id)
                if lead is None:
                    raise HTTPException(404)
                if lead.status in (LeadStatus.pending_approval, LeadStatus.enriched):
                    email = (f.get("email") or "").strip().lower()[:320]
                    lead.email = email or None
                    lead.draft_subject = (f.get("subject") or "").strip()[:200] or None
                    lead.draft_body = (f.get("body") or "").strip()[:4000] or None
            msg = "Saved."
        if action == "approve":
            try:
                when = approve(db, settings, lead_id)
                msg = f"Approved. First email around {when.astimezone(settings.business_tz):%d %b %H:%M}."
            except ApprovalError as exc:
                msg = str(exc)
        elif action == "skip":
            skip(db, lead_id)
            msg = "Skipped."
        elif action == "stop":
            with db.session() as s:
                lead = s.get(Lead, lead_id)
                if lead:
                    n = stop_lead(s, lead, LeadStatus.skipped, "stopped_by_owner")
                    msg = f"Stopped. {n} scheduled email(s) cancelled."
        elif action == "retry":
            with db.session() as s:
                lead = s.get(Lead, lead_id)
                if lead and lead.status in (LeadStatus.new, LeadStatus.enriched, LeadStatus.pending_approval):
                    lead.enrich_error = None
                    lead.status = LeadStatus.new
                    msg = "Queued for research."
        return RedirectResponse(f"/review/{lead_id}?msg={quote_plus(msg)}", 303)

    # ── Public ──────────────────────────────────────────────────────────────────────────────────────────────────────
    @app.get("/u/{token}")
    def unsub_page(token: str) -> HTMLResponse:
        return page(
            "Unsubscribe",
            f"""<h1>Stop emails from {escape(settings.outreach_from_name)}</h1>
<form method="post" action="/u/{escape(token)}"><p>Press the button and you won't hear from us again.</p>
<button class=primary type=submit>Unsubscribe</button></form>""",
        )

    @app.post("/u/{token}")
    def unsub(token: str) -> HTMLResponse:
        # Also the RFC 8058 one-click target (List-Unsubscribe-Post), so no Origin check here.
        ok = unsubscribe(db, settings, token)
        return page("Unsubscribed", "<h1>Done</h1><p>You won't get any more emails from us. Sorry for the bother.</p>" if ok else "<h1>Link not recognised</h1><p>Reply to the email with 'stop' and we'll remove you by hand.</p>")

    @app.post("/webhooks/brevo")
    async def brevo_webhook(request: Request, token: str = "") -> JSONResponse:
        if not settings.webhook_token or not secrets.compare_digest(token, settings.webhook_token):
            raise HTTPException(403)
        data = await request.json()
        events = data if isinstance(data, list) else [data]
        results = [handle_brevo_event(db, e, lambda t: send_alert(settings, t)) for e in events if isinstance(e, dict)]
        return JSONResponse({"ok": True, "results": results})

    return app
