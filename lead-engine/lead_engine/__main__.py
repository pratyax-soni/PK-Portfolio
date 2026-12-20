"""Command line. Every job can run once by hand (or from cron / GitHub Actions); `serve` runs the web page plus the
scheduler.

  python -m lead_engine migrate          create / update the database tables (run first)
  python -m lead_engine serve            review page on PUBLIC_URL + all background jobs
  python -m lead_engine collect-places   [--city Indore --category clinic]
  python -m lead_engine collect-rss
  python -m lead_engine enrich           [--limit 10]
  python -m lead_engine digest
  python -m lead_engine send
  python -m lead_engine check-replies
  python -m lead_engine purge
  python -m lead_engine status
"""

from __future__ import annotations

import argparse
import logging
import sys
from urllib.parse import urlsplit

from .config import load_settings
from .db import Database


def migrate(database_url: str) -> None:
    """Create or update the tables (Alembic). Safe to run any number of times."""
    from pathlib import Path

    from alembic import command
    from alembic.config import Config

    root = Path(__file__).resolve().parent.parent
    cfg = Config(str(root / "alembic.ini"))
    cfg.set_main_option("script_location", str(root / "migrations"))
    cfg.set_main_option("sqlalchemy.url", database_url)
    command.upgrade(cfg, "head")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="lead_engine")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sv = sub.add_parser("serve")
    sv.add_argument("--no-scheduler", action="store_true", help="only the web page")
    cp = sub.add_parser("collect-places")
    cp.add_argument("--city", action="append")
    cp.add_argument("--category", action="append")
    sub.add_parser("collect-rss")
    en = sub.add_parser("enrich")
    en.add_argument("--limit", type=int, default=10)
    for name in ("migrate", "digest", "send", "check-replies", "purge", "status"):
        sub.add_parser(name)
    args = ap.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    settings = load_settings()
    db = Database(settings.database_url)

    if args.cmd == "migrate":
        migrate(settings.database_url)
        print("database is up to date")
        return 0
    if args.cmd == "serve":
        migrate(settings.database_url)  # tables are always there before the page or the jobs start
        import uvicorn

        from .approval.web import create_app
        from .scheduler import build

        sch = None if args.no_scheduler else build(db, settings)
        if sch:
            sch.start()
        u = urlsplit(settings.public_url)
        import os

        # Listen only on this computer unless told otherwise (Docker sets BIND_HOST=0.0.0.0 inside the container).
        host = os.environ.get("BIND_HOST") or ("127.0.0.1" if u.hostname in ("127.0.0.1", "localhost") else "0.0.0.0")
        port = int(os.environ.get("PORT") or u.port or 8000)
        try:
            uvicorn.run(create_app(db, settings), host=host, port=port, proxy_headers=True)
        finally:
            if sch:
                sch.shutdown(wait=False)
        return 0
    if args.cmd == "collect-places":
        from .collectors.google_places import collect

        print(collect(db, settings, args.city, args.category))
    elif args.cmd == "collect-rss":
        from .collectors.rss_monitor import collect

        print(collect(db, settings))
    elif args.cmd == "enrich":
        from .workers.enricher import enrich_batch

        print(enrich_batch(db, settings, args.limit))
    elif args.cmd == "digest":
        from .approval.telegram import send_digest

        print(f"sent {send_digest(db, settings)} lead(s)")
    elif args.cmd == "send":
        from .workers.sender import send_due

        print(send_due(db, settings))
    elif args.cmd == "check-replies":
        from .approval.telegram import send_alert
        from .workers.replies import check_replies

        print(f"{check_replies(db, settings, lambda t: send_alert(settings, t))} reply(ies)")
    elif args.cmd == "purge":
        from .scheduler import purge_places_data

        print(f"cleared {purge_places_data(db, settings)} lead(s)")
    elif args.cmd == "status":
        from sqlalchemy import func, select

        from .budget import usage
        from .models import Lead

        with db.session() as s:
            for status, n in s.execute(select(Lead.status, func.count()).group_by(Lead.status)).all():
                print(f"{status.value:>17}: {n}")
            u = usage(s, settings)
            print(f"today: {u.emails_sent if u else 0}/{settings.max_daily_emails} emails, ${float(u.llm_usd) if u else 0:.3f}/${settings.max_daily_llm_usd} AI")
    return 0


if __name__ == "__main__":
    sys.exit(main())
