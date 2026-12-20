-- Website chatbot (POST /api/chat). One row per message, visitor and bot. No IP, no name: `visitor` is the same
-- daily-changing hash as page_views (used only for the hourly limit), `convo` is a random ID made in the browser
-- for one conversation. Rows older than 90 days are deleted by the chat endpoint.

CREATE TABLE chat_messages (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  ts        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  day       TEXT    NOT NULL,            -- YYYY-MM-DD, India time
  convo     TEXT    NOT NULL,            -- random conversation ID from the browser
  visitor   TEXT    NOT NULL,            -- daily-changing hash (see page_views)
  role      TEXT    NOT NULL,            -- user | bot
  text      TEXT    NOT NULL,
  provider  TEXT                         -- for bot rows: gemini | groq | limit | error
);
CREATE INDEX chat_messages_ts ON chat_messages (ts);
CREATE INDEX chat_messages_convo ON chat_messages (convo, id);
CREATE INDEX chat_messages_visitor ON chat_messages (visitor, ts);
