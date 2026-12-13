-- Owner dashboard (/admin): first-party page-view counting, blocked-spam counts and admin login throttling.
-- No IP address is stored anywhere. `visitor` is a hash of salt + date + IP + browser, so it changes every day:
-- it can count unique people per day but cannot follow anyone from one day to the next.

CREATE TABLE page_views (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  ts        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  day       TEXT    NOT NULL,            -- YYYY-MM-DD, India time
  path      TEXT    NOT NULL,            -- page path only, no query string
  referrer  TEXT,                        -- the referring site's host name only, NULL when direct or internal
  country   TEXT,                        -- two-letter code from Cloudflare
  device    TEXT    NOT NULL,            -- mobile | tablet | desktop
  visitor   TEXT    NOT NULL             -- daily-changing hash (see above)
);
CREATE INDEX page_views_day ON page_views (day);
CREATE INDEX page_views_ts ON page_views (ts);

-- Enquiries stopped before they were saved, so the owner can see the spam protection working.
CREATE TABLE blocked (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  ts      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reason  TEXT    NOT NULL               -- captcha | rate_limit | honeypot
);
CREATE INDEX blocked_ts ON blocked (ts);

-- Failed admin sign-ins, per hashed IP, to slow down password guessing.
CREATE TABLE admin_attempts (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  ts       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ip_hash  TEXT    NOT NULL
);
CREATE INDEX admin_attempts_ip ON admin_attempts (ip_hash, ts);
