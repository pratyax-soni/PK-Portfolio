from datetime import timedelta

import pytest
from sqlalchemy import select

from lead_engine.models import Lead, LeadStatus, OutreachSequence, StepStatus, Suppression
from lead_engine.workers.sender import (
    ApprovalError,
    approve,
    handle_brevo_event,
    in_business_hours,
    mark_replied,
    next_send_slot,
    send_due,
    unsubscribe,
    unsubscribe_token,
)

from .conftest import FakeTransport, tuesday


def steps(db, lead_id):
    with db.session() as s:
        return [(st.step_number, st.status) for st in s.scalars(select(OutreachSequence).where(OutreachSequence.lead_id == lead_id).order_by(OutreachSequence.step_number))]


def test_nothing_is_scheduled_without_approval(db, settings, pending_lead):
    t = FakeTransport()
    send_due(db, settings, t, now=tuesday(12))
    assert t.sent == [] and steps(db, pending_lead) == []


def test_slots_fall_in_business_hours(settings):
    friday_evening = tuesday(18) + timedelta(days=3)
    slot = next_send_slot(settings, friday_evening)
    assert in_business_hours(settings, slot)
    assert slot.astimezone(settings.business_tz).weekday() == 0  # Monday


def test_full_sequence_then_reply_cancels_followups(db, settings, pending_lead):
    t = FakeTransport()
    when = approve(db, settings, pending_lead, now=tuesday(11))
    assert in_business_hours(settings, when)
    r = send_due(db, settings, t, now=when + timedelta(minutes=1))
    assert r.sent == 1 and len(t.sent) == 1
    assert "/u/" in t.sent[0].text and "1 Test Road" in t.sent[0].text  # unsubscribe link + postal address
    assert steps(db, pending_lead) == [(1, StepStatus.sent), (2, StepStatus.scheduled), (3, StepStatus.scheduled)]

    with db.session() as s:
        due2 = s.scalars(select(OutreachSequence).where(OutreachSequence.step_number == 2)).one().scheduled_for
        due3 = s.scalars(select(OutreachSequence).where(OutreachSequence.step_number == 3)).one().scheduled_for
    assert timedelta(days=3) <= due2 - when < timedelta(days=6)
    assert timedelta(days=7) <= due3 - when < timedelta(days=10)

    alerts = []
    assert mark_replied(db, "INFO@sharmadental.example", alerts.append) is not None
    assert steps(db, pending_lead) == [(1, StepStatus.sent), (2, StepStatus.cancelled), (3, StepStatus.cancelled)]
    assert alerts and "2 follow-up(s) cancelled" in alerts[0]

    # Even when the follow-up dates come, nothing more is sent.
    send_due(db, settings, t, now=next_send_slot(settings, due3 + timedelta(days=1)))
    assert len(t.sent) == 1
    with db.session() as s:
        assert s.get(Lead, pending_lead).status == LeadStatus.replied
        assert s.get(Suppression, "info@sharmadental.example") is not None


def test_followup_is_sent_when_no_reply(db, settings, pending_lead):
    t = FakeTransport()
    when = approve(db, settings, pending_lead, now=tuesday(11))
    send_due(db, settings, t, now=when + timedelta(minutes=1))
    with db.session() as s:
        due2 = s.scalars(select(OutreachSequence).where(OutreachSequence.step_number == 2)).one().scheduled_for
    send_due(db, settings, t, now=due2 + timedelta(minutes=1))
    assert len(t.sent) == 2 and t.sent[1].subject.startswith("Re: ")


def test_unsubscribe_link_stops_everything(db, settings, pending_lead):
    t = FakeTransport()
    when = approve(db, settings, pending_lead, now=tuesday(11))
    send_due(db, settings, t, now=when + timedelta(minutes=1))
    assert unsubscribe(db, settings, "999.forged") is False
    assert unsubscribe(db, settings, unsubscribe_token(settings, pending_lead)) is True
    assert [st for _, st in steps(db, pending_lead)] == [StepStatus.sent, StepStatus.cancelled, StepStatus.cancelled]


def test_bounce_webhook_stops_and_suppresses(db, settings, pending_lead):
    when = approve(db, settings, pending_lead, now=tuesday(11))
    send_due(db, settings, FakeTransport(), now=when + timedelta(minutes=1))
    assert handle_brevo_event(db, {"event": "hard_bounce", "email": "info@sharmadental.example"}) == "bounced"
    with db.session() as s:
        assert s.get(Lead, pending_lead).status == LeadStatus.bounced
    assert all(st != StepStatus.scheduled for _, st in steps(db, pending_lead))


def test_approval_refused_without_email_or_when_suppressed(db, settings, pending_lead):
    with db.session() as s:
        s.get(Lead, pending_lead).email = None
    with pytest.raises(ApprovalError):
        approve(db, settings, pending_lead, now=tuesday(11))
    with db.session() as s:
        s.get(Lead, pending_lead).email = "info@sharmadental.example"
        s.add(Suppression(value="@sharmadental.example", reason="test"))
    with pytest.raises(ApprovalError):
        approve(db, settings, pending_lead, now=tuesday(11))


def test_no_sending_outside_business_hours(db, settings, pending_lead):
    t = FakeTransport()
    approve(db, settings, pending_lead, now=tuesday(11))
    r = send_due(db, settings, t, now=tuesday(23))
    assert r.outside_hours and t.sent == []


def test_failed_send_is_retried_and_does_not_use_the_cap(db, settings, pending_lead):
    when = approve(db, settings, pending_lead, now=tuesday(11))
    r = send_due(db, settings, FakeTransport(fail=True), now=when + timedelta(minutes=1))
    assert r.failed == 1 and steps(db, pending_lead) == [(1, StepStatus.scheduled)]
    t = FakeTransport()
    assert send_due(db, settings, t, now=when + timedelta(minutes=8)).sent == 1


def test_daily_email_cap(db, settings):
    from lead_engine.models import LeadSource

    ids = []
    with db.session() as s:
        for i in range(5):
            lead = Lead(source=LeadSource.inbound, business_name=f"B{i}", email=f"a{i}@b{i}.example", status=LeadStatus.pending_approval, draft_subject="S", draft_body="B")
            s.add(lead)
            s.flush()
            ids.append(lead.id)
    for i in ids:
        approve(db, settings, i, now=tuesday(11))
    t = FakeTransport()
    r = send_due(db, settings, t, now=tuesday(16), limit=10)
    assert len(t.sent) == settings.max_daily_emails == 3 and r.capped
