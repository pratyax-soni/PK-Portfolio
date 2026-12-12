-- Fake leads for local testing only: pnpm db:seed:local
-- Never run against production (--remote).
INSERT OR IGNORE INTO leads (submission_id, name, email, phone, company, service, message, ip_hash, user_agent)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'Sample Lead One', 'sample1@example.com', '+91 90000 00001', 'Sample Traders',
   'automation', 'Sample message: we copy orders from WhatsApp into a spreadsheet every evening.', 'seed', 'seed'),
  ('00000000-0000-4000-8000-000000000002', 'Sample Lead Two', 'sample2@example.com', NULL, NULL,
   'web-apps', 'Sample message: we need a booking page and an admin screen for our clinic.', 'seed', 'seed'),
  ('00000000-0000-4000-8000-000000000003', 'Sample Lead Three', 'sample3@example.com', NULL, 'Sample Startup',
   'not-sure', 'Sample message: we have an idea for an app and want to know where to start.', 'seed', 'seed');
