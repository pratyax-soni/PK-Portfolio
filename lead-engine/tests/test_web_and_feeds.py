from fastapi.testclient import TestClient
from sqlalchemy import select

from lead_engine.approval.web import create_app
from lead_engine.collectors.rss_monitor import match_keywords, parse_feed
from lead_engine.models import Lead, LeadStatus, OutreachSequence
from lead_engine.workers import enricher
from lead_engine.llm import LlmResult
from lead_engine.workers.sender import unsubscribe_token

AUTH = ("owner", "test-review")


def test_review_needs_password(db, settings):
    c = TestClient(create_app(db, settings))
    assert c.get("/review").status_code == 401
    assert c.get("/review", auth=("x", "wrong")).status_code == 401
    r = c.get("/review", auth=AUTH)
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"


def test_approve_from_the_page_and_cross_site_post_is_refused(db, settings, pending_lead):
    c = TestClient(create_app(db, settings))
    bad = c.post(f"/review/{pending_lead}", data={"action": "approve"}, auth=AUTH, headers={"origin": "https://evil.example"})
    assert bad.status_code == 403
    ok = c.post(
        f"/review/{pending_lead}",
        data={"action": "approve", "email": "info@sharmadental.example", "subject": "Edited subject", "body": "Edited."},
        auth=AUTH,
        headers={"origin": "http://testserver"},
        follow_redirects=False,
    )
    assert ok.status_code == 303 and "Approved" in ok.headers["location"]
    with db.session() as s:
        lead = s.get(Lead, pending_lead)
        assert lead.status == LeadStatus.approved and lead.draft_subject == "Edited subject"
        assert len(s.scalars(select(OutreachSequence)).all()) == 1


def test_page_escapes_lead_text(db, settings, pending_lead):
    with db.session() as s:
        s.get(Lead, pending_lead).business_name = "<script>alert(1)</script>"
    html = TestClient(create_app(db, settings)).get(f"/review/{pending_lead}", auth=AUTH).text
    assert "<script>alert(1)" not in html and "&lt;script&gt;" in html


def test_public_unsubscribe_and_webhook_token(db, settings, pending_lead):
    c = TestClient(create_app(db, settings))
    assert c.get(f"/u/{unsubscribe_token(settings, pending_lead)}").status_code == 200
    assert "Done" in c.post(f"/u/{unsubscribe_token(settings, pending_lead)}").text
    assert c.post("/webhooks/brevo?token=wrong", json={"event": "spam", "email": "x@y.z"}).status_code == 403
    assert c.post("/webhooks/brevo?token=hook-token", json={"event": "spam", "email": "x@y.z"}).json()["ok"] is True


RSS = """<?xml version="1.0"?><rss><channel>
<item><title>Need someone to automate our invoices</title><link>https://ex.example/1</link><description>Looking for invoice extraction help</description></item>
<item><title>Selling a bike</title><link>https://ex.example/2</link><description>nothing</description></item>
</channel></rss>"""


def test_feed_parsing_and_keywords():
    items = parse_feed(RSS)
    assert len(items) == 2
    assert match_keywords(items[0], ["automate", "invoice extraction", "WhatsApp bot"]) == ["automate", "invoice extraction"]
    assert match_keywords(items[1], ["automate"]) == []
    # "automated" alone is not the word "automate"
    assert match_keywords(type(items[0])("We automated it", "l", ""), ["automate"]) == []


def test_pick_emails_prefers_the_business_domain():
    found = ["Info@Biz.in", "x@gmail.com", "logo@2x.png", "info@biz.in"]
    assert enricher.pick_emails(found, "https://www.biz.in/") == ["info@biz.in"]
    assert enricher.pick_emails(["owner@gmail.com"], "https://biz.in") == ["owner@gmail.com"]


def test_enrich_scores_and_respects_the_ai_cap(db, settings, monkeypatch):
    from lead_engine.models import LeadSource

    with db.session() as s:
        for i in range(3):
            s.add(Lead(source=LeadSource.google_maps, business_name=f"Clinic {i}", website_url=None, status=LeadStatus.new))
    calls = []

    def fake_llm(settings_, system, user, schema, max_tokens):
        calls.append(user)
        return LlmResult({"fit_score": 9, "pain_points": ["no website"], "observation": "No site.", "subject": "Hi", "body": "A. B. C?"}, 300, 200)

    monkeypatch.setattr(enricher, "complete_json", fake_llm)
    out = enricher.enrich_batch(db, settings, limit=10)
    # Each call reserves ~$0.003; cap is $0.01, real usage settles lower, so the cap stops it before all are done
    # or lets all three through, but it never lets spend pass the cap.
    from lead_engine.models import DailyBudgetLog

    with db.session() as s:
        spent = sum(float(r.llm_usd) for r in s.scalars(select(DailyBudgetLog)))
        assert spent <= settings.max_daily_llm_usd
        done = s.scalars(select(Lead).where(Lead.status == LeadStatus.pending_approval)).all()
    assert len(done) == out.get("enriched", 0) == len(calls) >= 1
    assert all(l.fit_score == 9 for l in done)


def test_enrich_stops_when_budget_is_zero(db, settings, monkeypatch):
    import dataclasses

    from lead_engine.models import LeadSource

    broke = dataclasses.replace(settings, max_daily_llm_usd=0.0)
    with db.session() as s:
        s.add(Lead(source=LeadSource.google_maps, business_name="X", status=LeadStatus.new))
    monkeypatch.setattr(enricher, "complete_json", lambda *a: (_ for _ in ()).throw(AssertionError("must not call the AI")))
    assert enricher.enrich_batch(db, broke) == {"capped": 1}
