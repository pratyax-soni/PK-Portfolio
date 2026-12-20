"""Outreach: send approved emails through Brevo, then the day-3 and day-7 follow-ups, and stop the moment anyone replies,
unsubscribes, bounces or reports spam.

Rules enforced here (not just in the UI):
- Only a lead a person approved (status approved/sent) is ever emailed; approval schedules step 1 only.
- At most MAX_DAILY_EMAILS a day, only on business days and hours (BUSINESS_TZ), with random spacing.
- Never to a suppressed address or domain. Every email has a one-click unsubscribe link and the postal address.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import random
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, time, timedelta, timezone

from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from ..budget import release_email, reserve_email
from ..config import Settings
from ..db import Database
from ..http import request
from ..models import Lead, LeadStatus, OutreachSequence, StepStatus, Suppression, utcnow

log = logging.getLogger("lead_engine.sender")


# ── Timing ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def in_business_hours(settings: Settings, now: datetime) -> bool:
    local = now.astimezone(settings.business_tz)
    start, end = settings.business_hours
    return local.weekday() in settings.business_days and start <= local.hour < end


def next_send_slot(settings: Settings, after: datetime, rng: random.Random | None = None) -> datetime:
    """A random moment in business hours at or after `after` (spacing so emails don't go out in a burst)."""
    rng = rng or random.Random()
    if in_business_hours(settings, after):
        return after + timedelta(minutes=rng.randint(2, 25))
    local = after.astimezone(settings.business_tz)
    start, end = settings.business_hours
    day = local.date() if local.hour < start else local.date() + timedelta(days=1)
    while day.weekday() not in settings.business_days:
        day += timedelta(days=1)
    opening = datetime.combine(day, time(start), tzinfo=settings.business_tz)
    window = max(1, (end - start) * 60 - 30)
    return opening + timedelta(minutes=rng.randint(5, min(window, 150)))


# ── Unsubscribe links ───────────────────────────────────────────────────────────────────────────────────────────────
def unsubscribe_token(settings: Settings, lead_id: int) -> str:
    sig = hmac.new(settings.secret_key.encode(), f"unsub:{lead_id}".encode(), hashlib.sha256).hexdigest()[:24]
    return f"{lead_id}.{sig}"


def lead_from_token(settings: Settings, token: str) -> int | None:
    try:
        lead_id = int(token.split(".", 1)[0])
    except ValueError:
        return None
    return lead_id if settings.secret_key and hmac.compare_digest(unsubscribe_token(settings, lead_id), token) else None


# ── Suppression and stopping ────────────────────────────────────────────────────────────────────────────────────────
def is_suppressed(s: Session, email: str) -> bool:
    email = email.lower()
    domain = "@" + email.split("@")[-1]
    return s.scalars(select(Suppression).where(or_(Suppression.value == email, Suppression.value == domain))).first() is not None


def suppress(s: Session, value: str, reason: str) -> None:
    value = value.lower().strip()
    if value and s.get(Suppression, value) is None:
        s.add(Suppression(value=value, reason=reason))


def cancel_followups(s: Session, lead_id: int) -> int:
    res = s.execute(
        update(OutreachSequence)
        .where(OutreachSequence.lead_id == lead_id, OutreachSequence.status == StepStatus.scheduled)
        .values(status=StepStatus.cancelled)
    )
    return res.rowcount or 0


def stop_lead(s: Session, lead: Lead, status: LeadStatus, reason: str) -> int:
    """A reply, bounce, unsubscribe or spam report: cancel what's left and never email this address again."""
    cancelled = cancel_followups(s, lead.id)
    lead.status = status
    if lead.email:
        suppress(s, lead.email, reason)
    return cancelled


def mark_replied(db: Database, from_email: str, alert: Callable[[str], None] | None = None) -> Lead | None:
    """Called by the IMAP checker or the webhook when a lead writes back."""
    from_email = from_email.lower().strip()
    with db.session() as s:
        lead = s.scalars(
            select(Lead).where(Lead.email == from_email, Lead.status.in_([LeadStatus.approved, LeadStatus.sent])).limit(1)
        ).first()
        if lead is None:
            return None
        cancelled = stop_lead(s, lead, LeadStatus.replied, "replied")
        name = lead.business_name
    if alert:
        alert(f"Reply from {name} ({from_email}). {cancelled} follow-up(s) cancelled. Answer them yourself.")
    return lead


# ── Approval ────────────────────────────────────────────────────────────────────────────────────────────────────────
class ApprovalError(ValueError):
    pass


def approve(db: Database, settings: Settings, lead_id: int, subject: str | None = None, body: str | None = None, now: datetime | None = None) -> datetime:
    """A person approved this email. Schedules step 1; follow-ups are added only after step 1 is sent."""
    now = now or utcnow()
    with db.session() as s:
        lead = s.get(Lead, lead_id)
        if lead is None or lead.status not in (LeadStatus.pending_approval, LeadStatus.enriched):
            raise ApprovalError("This lead is not waiting for approval.")
        if subject is not None:
            lead.draft_subject = subject.strip()[:200]
        if body is not None:
            lead.draft_body = body.strip()[:4000]
        if not lead.email:
            raise ApprovalError("No email address. Add one published by the business before approving.")
        if is_suppressed(s, lead.email):
            raise ApprovalError("This address or domain asked not to be emailed.")
        if not (lead.draft_subject and lead.draft_body):
            raise ApprovalError("Subject and message can't be empty.")
        when = next_send_slot(settings, now)
        s.add(OutreachSequence(lead_id=lead.id, step_number=1, scheduled_for=when, status=StepStatus.scheduled))
        lead.status = LeadStatus.approved
        return when


def skip(db: Database, lead_id: int) -> None:
    with db.session() as s:
        lead = s.get(Lead, lead_id)
        if lead and lead.status in (LeadStatus.pending_approval, LeadStatus.enriched, LeadStatus.new):
            lead.status = LeadStatus.skipped


# ── Email content ───────────────────────────────────────────────────────────────────────────────────────────────────
FOLLOW_UPS = {
    2: "Just bringing this back to the top of your inbox in case it got buried. Happy to record the 2-minute video audit if it's useful; a one-word reply is enough.",
    3: "Last note from me on this. If now isn't the right time, no problem at all, and I won't write again. If it ever becomes useful, just reply to this email.",
}


@dataclass
class Email:
    to: str
    subject: str
    text: str
    unsubscribe_url: str


def build_email(settings: Settings, lead: Lead, step: int) -> Email:
    unsub = f"{settings.public_url}/u/{unsubscribe_token(settings, lead.id)}"
    main = lead.draft_body if step == 1 else FOLLOW_UPS[step]
    subject = lead.draft_subject if step == 1 else f"Re: {lead.draft_subject}"
    text = (
        f"Hi {lead.business_name} team,\n\n{main}\n\n{settings.outreach_from_name}\n\n"
        f"--\nYou got this one-off note because your business email is published on your website.\n"
        f"Don't want any more? {unsub}\n{settings.outreach_postal_address}"
    )
    return Email(to=lead.email or "", subject=subject or "", text=text, unsubscribe_url=unsub)


Transport = Callable[[Settings, Email], str]


def brevo_transport(settings: Settings, email: Email) -> str:
    """Send through Brevo's transactional API. Returns Brevo's message ID."""
    res = request(
        "POST",
        "https://api.brevo.com/v3/smtp/email",
        headers={"api-key": settings.brevo_api_key, "accept": "application/json"},
        json={
            "sender": {"email": settings.outreach_from_email, "name": settings.outreach_from_name},
            "replyTo": {"email": settings.outreach_from_email},
            "to": [{"email": email.to}],
            "subject": email.subject,
            "textContent": email.text,
            "headers": {"List-Unsubscribe": f"<{email.unsubscribe_url}>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"},
            "tags": ["outreach"],
        },
        attempts=2,
    )
    if res.status_code >= 300:
        raise RuntimeError(f"brevo {res.status_code}: {res.text[:300]}")
    return res.json().get("messageId", "")


# ── The send loop ───────────────────────────────────────────────────────────────────────────────────────────────────
@dataclass
class SendResult:
    sent: int = 0
    failed: int = 0
    capped: bool = False
    outside_hours: bool = False


def send_due(db: Database, settings: Settings, transport: Transport | None = None, now: datetime | None = None, limit: int = 5) -> SendResult:
    """Send steps that are due. A few per run; the scheduler runs this every few minutes, which spreads them out."""
    now = now or utcnow()
    r = SendResult()
    if not in_business_hours(settings, now):
        r.outside_hours = True
        return r
    if transport is None:
        if not settings.can_send:
            raise RuntimeError("Sending needs BREVO_API_KEY, OUTREACH_FROM_EMAIL, OUTREACH_POSTAL_ADDRESS and SECRET_KEY.")
        transport = brevo_transport
    with db.session() as s:
        due = s.scalars(
            select(OutreachSequence.id)
            .join(Lead)
            .where(
                OutreachSequence.status == StepStatus.scheduled,
                OutreachSequence.scheduled_for <= now,
                Lead.status.in_([LeadStatus.approved, LeadStatus.sent]),
            )
            .order_by(OutreachSequence.scheduled_for)
            .limit(limit)
        ).all()

    for step_id in due:
        with db.session() as s:
            step = s.get(OutreachSequence, step_id)
            lead = step.lead
            # Re-check everything at send time: a reply or unsubscribe may have arrived since it was scheduled.
            if step.status != StepStatus.scheduled or lead.status not in (LeadStatus.approved, LeadStatus.sent):
                continue
            if not lead.email or is_suppressed(s, lead.email):
                stop_lead(s, lead, LeadStatus.skipped, "suppressed")
                continue
            if not reserve_email(s, settings, now):
                r.capped = True
                break
            email = build_email(settings, lead, step.step_number)
            # Claim the step so a second worker can't send it too.
            claimed = s.execute(
                update(OutreachSequence)
                .where(OutreachSequence.id == step.id, OutreachSequence.status == StepStatus.scheduled)
                .values(status=StepStatus.sent, sent_at=now)
            ).rowcount
            if claimed != 1:
                release_email(s, settings, now)
                continue
            s.commit()
            try:
                message_id = transport(settings, email)
            except Exception as exc:  # put it back for the next run, and give back the email slot
                s.execute(update(OutreachSequence).where(OutreachSequence.id == step.id).values(status=StepStatus.scheduled, sent_at=None, error=str(exc)[:1000]))
                release_email(s, settings, now)
                r.failed += 1
                continue
            s.execute(update(OutreachSequence).where(OutreachSequence.id == step.id).values(message_id=message_id, error=None))
            if step.step_number == 1:
                lead.status = LeadStatus.sent
                for n, days in zip((2, 3), settings.followup_days):
                    s.add(OutreachSequence(lead_id=lead.id, step_number=n, scheduled_for=next_send_slot(settings, now + timedelta(days=days)), status=StepStatus.scheduled))
            r.sent += 1
    return r


def handle_brevo_event(db: Database, event: dict, alert: Callable[[str], None] | None = None) -> str:
    """Brevo transactional webhook: bounces, spam reports and unsubscribes stop the sequence for good."""
    kind = str(event.get("event", "")).lower()
    email = str(event.get("email", "")).lower().strip()
    if not email:
        return "ignored"
    stops = {
        "hard_bounce": (LeadStatus.bounced, "bounced"),
        "invalid_email": (LeadStatus.bounced, "bounced"),
        "blocked": (LeadStatus.bounced, "blocked"),
        "spam": (LeadStatus.skipped, "spam_report"),
        "complaint": (LeadStatus.skipped, "spam_report"),
        "unsubscribed": (LeadStatus.skipped, "unsubscribed"),
    }
    if kind in ("reply", "replied", "inbound"):
        return "replied" if mark_replied(db, email, alert) else "unknown"
    if kind not in stops:
        return "ignored"
    status, reason = stops[kind]
    with db.session() as s:
        suppress(s, email, reason)
        for lead in s.scalars(select(Lead).where(Lead.email == email)).all():
            stop_lead(s, lead, status, reason)
    if alert and kind in ("spam", "complaint"):
        alert(f"Spam report from {email}. They will never be emailed again.")
    return reason


def unsubscribe(db: Database, settings: Settings, token: str) -> bool:
    lead_id = lead_from_token(settings, token)
    if lead_id is None:
        return False
    with db.session() as s:
        lead = s.get(Lead, lead_id)
        if lead is None:
            return False
        stop_lead(s, lead, LeadStatus.skipped, "unsubscribed")
    return True


def now_utc() -> datetime:
    return datetime.now(timezone.utc)
