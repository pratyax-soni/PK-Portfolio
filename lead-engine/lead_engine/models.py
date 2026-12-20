"""Database tables (SQLAlchemy 2.0). The Alembic migration in migrations/versions mirrors this file."""

from __future__ import annotations

import enum
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Date, DateTime, Enum, Float, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """Always stored as UTC and read back timezone-aware, on SQLite (which keeps no zone) and PostgreSQL alike."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        value = value.astimezone(timezone.utc)
        return value.replace(tzinfo=None) if dialect.name == "sqlite" else value

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


class Base(DeclarativeBase):
    pass


class LeadSource(str, enum.Enum):
    google_maps = "google_maps"
    rss_trigger = "rss_trigger"
    inbound = "inbound"


class LeadStatus(str, enum.Enum):
    new = "new"
    enriched = "enriched"
    pending_approval = "pending_approval"
    approved = "approved"
    sent = "sent"
    replied = "replied"
    skipped = "skipped"
    bounced = "bounced"


class StepStatus(str, enum.Enum):
    scheduled = "scheduled"
    sent = "sent"
    cancelled = "cancelled"


class Lead(Base):
    __tablename__ = "leads"

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[LeadSource] = mapped_column(Enum(LeadSource, native_enum=False, length=20))
    business_name: Mapped[str] = mapped_column(String(300))
    category: Mapped[str | None] = mapped_column(String(200))
    city: Mapped[str | None] = mapped_column(String(120))
    website_url: Mapped[str | None] = mapped_column(String(500))
    email: Mapped[str | None] = mapped_column(String(320))
    phone: Mapped[str | None] = mapped_column(String(40))
    rating: Mapped[float | None] = mapped_column(Float)
    review_count: Mapped[int | None] = mapped_column(Integer)
    raw_payload_json: Mapped[dict | None] = mapped_column(JSON)
    status: Mapped[LeadStatus] = mapped_column(Enum(LeadStatus, native_enum=False, length=20), default=LeadStatus.new, index=True)
    fit_score: Mapped[int | None] = mapped_column(Integer)
    pain_points_json: Mapped[list | None] = mapped_column(JSON)
    ai_observation: Mapped[str | None] = mapped_column(Text)
    draft_subject: Mapped[str | None] = mapped_column(String(200))
    draft_body: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow, onupdate=utcnow)

    # Duplicate keys (normalised); see dedupe.py.
    place_id: Mapped[str | None] = mapped_column(String(200), unique=True)
    domain: Mapped[str | None] = mapped_column(String(253), index=True)
    phone_key: Mapped[str | None] = mapped_column(String(20), index=True)
    source_url: Mapped[str | None] = mapped_column(String(1000), unique=True)  # RSS item link
    signals_json: Mapped[list | None] = mapped_column(JSON)
    enrich_error: Mapped[str | None] = mapped_column(Text)
    digest_sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime())

    steps: Mapped[list[OutreachSequence]] = relationship(back_populates="lead", order_by="OutreachSequence.step_number")


class OutreachSequence(Base):
    __tablename__ = "outreach_sequences"
    __table_args__ = (UniqueConstraint("lead_id", "step_number"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    lead_id: Mapped[int] = mapped_column(ForeignKey("leads.id", ondelete="CASCADE"), index=True)
    step_number: Mapped[int] = mapped_column(Integer)  # 1 first email, 2 day-3 follow-up, 3 day-7 follow-up
    scheduled_for: Mapped[datetime] = mapped_column(UTCDateTime(), index=True)
    sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    status: Mapped[StepStatus] = mapped_column(Enum(StepStatus, native_enum=False, length=20), default=StepStatus.scheduled, index=True)
    message_id: Mapped[str | None] = mapped_column(String(300))
    error: Mapped[str | None] = mapped_column(Text)

    lead: Mapped[Lead] = relationship(back_populates="steps")


class DailyBudgetLog(Base):
    """One row per day: what was spent, so the caps hold across restarts."""

    __tablename__ = "daily_budget_log"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    llm_input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    llm_output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    llm_usd: Mapped[float] = mapped_column(Numeric(10, 4), default=0)
    emails_sent: Mapped[int] = mapped_column(Integer, default=0)
    places_calls: Mapped[int] = mapped_column(Integer, default=0)


class Suppression(Base):
    """Addresses and domains that must never be emailed again (unsubscribed, replied 'no', bounced, spam report)."""

    __tablename__ = "suppressions"

    value: Mapped[str] = mapped_column(String(320), primary_key=True)  # lower-case email or @domain
    reason: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow)
