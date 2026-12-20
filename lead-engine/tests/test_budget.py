from datetime import timedelta
from decimal import Decimal

from lead_engine.budget import llm_cost, reserve_email, reserve_llm, reserve_places_call, settle_llm

from .conftest import tuesday


def test_llm_cap_is_never_exceeded(db, settings):
    # Cap $0.01; one call reserves 1000 in ($0.001) + 1000 out ($0.004) = $0.005.
    now = tuesday(11)
    with db.session() as s:
        a = reserve_llm(s, settings, 1000, 1000, now)
        b = reserve_llm(s, settings, 1000, 1000, now)
        c = reserve_llm(s, settings, 1000, 1000, now)
    assert a == b == Decimal("0.005")
    assert c is None  # third would make $0.015


def test_settle_replaces_reservation_with_real_usage(db, settings):
    now = tuesday(11)
    with db.session() as s:
        r = reserve_llm(s, settings, 1000, 1000, now)
        settle_llm(s, settings, r, 500, 100, now)  # real: $0.0005 + $0.0004
    with db.session() as s:
        from lead_engine.models import DailyBudgetLog

        row = s.get(DailyBudgetLog, now.astimezone(settings.business_tz).date())
        assert Decimal(str(row.llm_usd)) == llm_cost(settings, 500, 100)
        assert row.llm_input_tokens == 500 and row.llm_output_tokens == 100


def test_email_cap_and_new_day(db, settings):
    now = tuesday(11)
    with db.session() as s:
        assert [reserve_email(s, settings, now) for _ in range(4)] == [True, True, True, False]
        assert reserve_email(s, settings, now + timedelta(days=1)) is True  # a new day starts fresh


def test_places_cap(db, settings):
    now = tuesday(9)
    with db.session() as s:
        assert [reserve_places_call(s, settings, now) for _ in range(3)] == [True, True, False]
