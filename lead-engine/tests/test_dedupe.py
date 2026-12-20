from lead_engine.collectors.google_places import save_place, signals_for
from lead_engine.dedupe import find_duplicate, normalise_domain, normalise_phone


def test_normalise_domain():
    assert normalise_domain("https://WWW.Example.co.in/about?x=1") == "example.co.in"
    assert normalise_domain("example.com") == "example.com"
    assert normalise_domain("https://www.facebook.com/mybiz") is None  # shared host says nothing
    assert normalise_domain("https://mybiz.business.site") is None
    assert normalise_domain("") is None and normalise_domain(None) is None


def test_normalise_phone():
    assert normalise_phone("+91 98765-43210") == "9876543210"
    assert normalise_phone("098765 43210") == "9876543210"
    assert normalise_phone("12345") is None


def place(pid, site=None, phone=None, rating=4.5, reviews=50):
    return {"id": pid, "displayName": {"text": f"Biz {pid}"}, "websiteUri": site, "nationalPhoneNumber": phone, "rating": rating, "userRatingCount": reviews}


def test_same_place_id_domain_or_phone_is_one_lead(db):
    assert save_place(db, place("p1", "https://www.biz.in", "98765 43210"), city="Indore", category="clinic") == 1
    assert save_place(db, place("p1"), city="Indore", category="clinic") == 0  # same place ID
    assert save_place(db, place("p2", "http://biz.in/contact"), city="Indore", category="clinic") == 0  # same domain
    assert save_place(db, place("p3", None, "+91-9876543210"), city="Indore", category="clinic") == 0  # same phone
    assert save_place(db, place("p4", "https://other.in"), city="Indore", category="clinic") == 1


def test_shared_hosts_do_not_merge_different_businesses(db):
    assert save_place(db, place("a", "https://facebook.com/a"), city="X", category="c") == 1
    assert save_place(db, place("b", "https://facebook.com/b"), city="X", category="c") == 1


def test_find_duplicate_with_nothing_to_match(db):
    with db.session() as s:
        assert find_duplicate(s) is None


def test_signals():
    assert signals_for(place("x", None)) == ["well_reviewed", "no_website"]
    assert signals_for(place("x", "https://instagram.com/x", rating=3.9)) == ["social_page_only"]
