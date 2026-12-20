"""Telegram: a morning digest of the best leads with Approve / Skip buttons, and alerts (replies, spam reports).

Talks to the Bot API directly over HTTPS (no extra library). Only button presses from TELEGRAM_CHAT_ID are obeyed.
"Edit" is done on the review page, whose link is in each message.
"""

from __future__ import annotations

import logging

from sqlalchemy import select

from ..config import Settings
from ..db import Database
from ..http import request
from ..models import Lead, LeadStatus, utcnow
from ..workers.sender import ApprovalError, approve, skip

log = logging.getLogger("lead_engine.telegram")

_offset = 0  # last handled update; Telegram re-sends unhandled ones after a restart, and approving twice is a no-op


def _api(settings: Settings, method: str, **payload) -> dict:
    res = request("POST", f"https://api.telegram.org/bot{settings.telegram_bot_token}/{method}", json=payload, timeout=40, attempts=2)
    body = res.json() if res.headers.get("content-type", "").startswith("application/json") else {}
    if not body.get("ok"):
        raise RuntimeError(f"telegram {method}: {res.status_code} {str(body)[:200]}")
    return body


def enabled(settings: Settings) -> bool:
    return bool(settings.telegram_bot_token and settings.telegram_chat_id)


def send_alert(settings: Settings, text: str) -> None:
    if not enabled(settings):
        log.info("alert (Telegram off): %s", text)
        return
    try:
        _api(settings, "sendMessage", chat_id=settings.telegram_chat_id, text=text[:4000], disable_web_page_preview=True)
    except Exception as exc:
        log.warning("telegram alert failed: %s", exc)


def lead_card(settings: Settings, lead: Lead) -> str:
    pains = "; ".join(lead.pain_points_json or []) or "none noted"
    return (
        f"{lead.business_name} · fit {lead.fit_score}/10\n"
        f"{lead.category or ''} · {lead.city or ''} · {lead.email or 'NO EMAIL (add one on the review page)'}\n"
        f"Seen: {lead.ai_observation or ''}\nPain points: {pains}\n\n"
        f"Subject: {lead.draft_subject or ''}\n{lead.draft_body or ''}\n\n"
        f"Edit: {settings.public_url}/review/{lead.id}"
    )[:3900]


def send_digest(db: Database, settings: Settings) -> int:
    """The top DIGEST_SIZE leads waiting for approval (fit >= MIN_FIT_SCORE) not sent in a digest before."""
    if not enabled(settings):
        return 0
    with db.session() as s:
        leads = s.scalars(
            select(Lead)
            .where(Lead.status == LeadStatus.pending_approval, Lead.digest_sent_at.is_(None), Lead.fit_score >= settings.min_fit_score)
            .order_by(Lead.fit_score.desc(), Lead.id)
            .limit(settings.digest_size)
        ).all()
        if not leads:
            return 0
        _api(settings, "sendMessage", chat_id=settings.telegram_chat_id, text=f"Good morning. {len(leads)} lead(s) to review. Nothing is sent until you approve.")
        for lead in leads:
            buttons = [[{"text": "✅ Approve", "callback_data": f"approve:{lead.id}"}, {"text": "⏭ Skip", "callback_data": f"skip:{lead.id}"}]]
            _api(settings, "sendMessage", chat_id=settings.telegram_chat_id, text=lead_card(settings, lead), reply_markup={"inline_keyboard": buttons}, disable_web_page_preview=True)
            lead.digest_sent_at = utcnow()
        return len(leads)


def poll_buttons(db: Database, settings: Settings, wait: int = 0) -> int:
    """Handle Approve / Skip presses. Run every minute (wait=0) or as a long poll."""
    global _offset
    if not enabled(settings):
        return 0
    body = _api(settings, "getUpdates", offset=_offset + 1, timeout=wait, allowed_updates=["callback_query"])
    handled = 0
    for upd in body.get("result", []):
        _offset = max(_offset, upd["update_id"])
        cq = upd.get("callback_query")
        if not cq:
            continue
        chat = str(((cq.get("message") or {}).get("chat") or {}).get("id", ""))
        if chat != str(settings.telegram_chat_id):
            continue  # someone else found the bot: ignore
        action, _, raw_id = str(cq.get("data", "")).partition(":")
        try:
            lead_id = int(raw_id)
        except ValueError:
            continue
        try:
            if action == "approve":
                when = approve(db, settings, lead_id)
                note = f"Approved. First email goes out around {when.astimezone(settings.business_tz):%d %b %H:%M}."
            elif action == "skip":
                skip(db, lead_id)
                note = "Skipped."
            else:
                continue
        except ApprovalError as exc:
            note = str(exc)
        _api(settings, "answerCallbackQuery", callback_query_id=cq["id"], text=note[:190], show_alert=True)
        handled += 1
    return handled
