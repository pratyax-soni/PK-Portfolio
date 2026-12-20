from __future__ import annotations

import dataclasses
from datetime import datetime, timedelta, timezone

import pytest

from lead_engine.config import load_settings
from lead_engine.db import Database
from lead_engine.models import Base, Lead, LeadSource, LeadStatus

IST = timezone(timedelta(hours=5, minutes=30))


@pytest.fixture
def settings(tmp_path):
    base = load_settings(env_file=tmp_path / "missing.env")
    return dataclasses.replace(
        base,
        database_url=f"sqlite:///{tmp_path / 't.db'}",
        business_tz=IST,
        business_hours=(10, 17),
        business_days=[0, 1, 2, 3, 4],
        max_daily_emails=3,
        max_daily_llm_usd=0.01,
        llm_input_usd_per_m=1.0,
        llm_output_usd_per_m=4.0,
        max_daily_places_calls=2,
        secret_key="test-secret",
        review_password="test-review",
        webhook_token="hook-token",
        public_url="http://testserver",
        outreach_postal_address="1 Test Road, Indore",
        outreach_from_email="hello@outreach.example",
        min_fit_score=7,
    )


@pytest.fixture
def db(settings):
    d = Database(settings.database_url)
    Base.metadata.create_all(d.engine)
    return d


def tuesday(hour: int, minute: int = 0) -> datetime:
    """A fixed Tuesday in India time (business day), as UTC."""
    return datetime(2026, 12, 15, hour, minute, tzinfo=IST).astimezone(timezone.utc)


@pytest.fixture
def pending_lead(db):
    with db.session() as s:
        lead = Lead(
            source=LeadSource.google_maps,
            business_name="Sharma Dental",
            email="info@sharmadental.example",
            website_url="https://sharmadental.example",
            status=LeadStatus.pending_approval,
            fit_score=8,
            draft_subject="Online booking for Sharma Dental",
            draft_body="One. Two. Three?",
        )
        s.add(lead)
        s.flush()
        return lead.id


class FakeTransport:
    def __init__(self, fail: bool = False):
        self.sent = []
        self.fail = fail

    def __call__(self, settings, email):
        if self.fail:
            raise RuntimeError("brevo down")
        self.sent.append(email)
        return f"<msg-{len(self.sent)}@test>"
