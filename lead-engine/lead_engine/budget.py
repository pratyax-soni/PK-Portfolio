"""Daily caps that hold across restarts: AI spend, emails sent, Google Places calls.

Each spend is reserved *before* the work with a conditional UPDATE (… WHERE used + n <= cap), so two workers can
never both squeeze under the cap. The day is the business day (India time by default).
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import Settings
from .models import DailyBudgetLog


def today(settings: Settings, now: datetime | None = None) -> date:
    return (now or datetime.now(settings.business_tz)).astimezone(settings.business_tz).date()


def _row(s: Session, day: date) -> DailyBudgetLog:
    row = s.get(DailyBudgetLog, day)
    if row is None:
        try:
            with s.begin_nested():
                row = DailyBudgetLog(day=day, llm_input_tokens=0, llm_output_tokens=0, llm_usd=Decimal("0"), emails_sent=0, places_calls=0)
                s.add(row)
        except IntegrityError:  # another worker created it first
            row = s.get(DailyBudgetLog, day)
    return row


def llm_cost(settings: Settings, input_tokens: int, output_tokens: int) -> Decimal:
    usd = input_tokens * settings.llm_input_usd_per_m / 1_000_000 + output_tokens * settings.llm_output_usd_per_m / 1_000_000
    return Decimal(str(round(usd, 6)))


def reserve_llm(s: Session, settings: Settings, est_input: int, est_output: int, now: datetime | None = None) -> Decimal | None:
    """Reserve the worst-case cost of one AI call. Returns the reserved amount, or None if it would break the cap."""
    day = today(settings, now)
    _row(s, day)
    cost = llm_cost(settings, est_input, est_output)
    cap = Decimal(str(settings.max_daily_llm_usd))
    res = s.execute(
        update(DailyBudgetLog)
        .where(DailyBudgetLog.day == day, DailyBudgetLog.llm_usd + cost <= cap)
        .values(llm_usd=DailyBudgetLog.llm_usd + cost)
    )
    s.flush()
    return cost if res.rowcount == 1 else None


def settle_llm(
    s: Session, settings: Settings, reserved: Decimal, input_tokens: int, output_tokens: int, now: datetime | None = None
) -> None:
    """Replace the reservation with what the call really used (as reported by the provider)."""
    day = today(settings, now)
    actual = llm_cost(settings, input_tokens, output_tokens)
    s.execute(
        update(DailyBudgetLog)
        .where(DailyBudgetLog.day == day)
        .values(
            llm_usd=DailyBudgetLog.llm_usd - reserved + actual,
            llm_input_tokens=DailyBudgetLog.llm_input_tokens + input_tokens,
            llm_output_tokens=DailyBudgetLog.llm_output_tokens + output_tokens,
        )
    )
    s.flush()


def reserve_email(s: Session, settings: Settings, now: datetime | None = None) -> bool:
    day = today(settings, now)
    _row(s, day)
    res = s.execute(
        update(DailyBudgetLog)
        .where(DailyBudgetLog.day == day, DailyBudgetLog.emails_sent < settings.max_daily_emails)
        .values(emails_sent=DailyBudgetLog.emails_sent + 1)
    )
    s.flush()
    return res.rowcount == 1


def release_email(s: Session, settings: Settings, now: datetime | None = None) -> None:
    """Give back a reserved email slot when the send failed."""
    s.execute(
        update(DailyBudgetLog)
        .where(DailyBudgetLog.day == today(settings, now), DailyBudgetLog.emails_sent > 0)
        .values(emails_sent=DailyBudgetLog.emails_sent - 1)
    )
    s.flush()


def reserve_places_call(s: Session, settings: Settings, now: datetime | None = None) -> bool:
    day = today(settings, now)
    _row(s, day)
    res = s.execute(
        update(DailyBudgetLog)
        .where(DailyBudgetLog.day == day, DailyBudgetLog.places_calls < settings.max_daily_places_calls)
        .values(places_calls=DailyBudgetLog.places_calls + 1)
    )
    s.flush()
    return res.rowcount == 1


def usage(s: Session, settings: Settings) -> DailyBudgetLog | None:
    return s.scalars(select(DailyBudgetLog).where(DailyBudgetLog.day == today(settings))).first()
