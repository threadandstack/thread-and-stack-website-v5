-- Outbox for website form submissions. Notion is the record; this table only makes sure
-- nothing is lost when Notion is slow or down. Each submission is saved here first, written
-- to Notion, and retried on a schedule until it lands. Synced rows are removed after 30 days.
CREATE TABLE IF NOT EXISTS form_submissions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  notion_page_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  synced_at TEXT
);
CREATE INDEX IF NOT EXISTS form_submissions_status ON form_submissions (status, created_at);
