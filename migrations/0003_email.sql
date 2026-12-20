-- Email plumbing. These need instant lookups at send time, which is why they live here and not in Notion.

-- Addresses that must never be emailed again (unsubscribes, bounces, complaints).
CREATE TABLE IF NOT EXISTS suppressed_emails (
  email TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- One unsubscribe token per address, placed in every email's unsubscribe link.
CREATE TABLE IF NOT EXISTS email_unsubscribe_tokens (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- A record of every send attempt. message_id is the caller's idempotency key:
-- the same key is never sent twice.
CREATE TABLE IF NOT EXISTS email_send_log (
  id TEXT PRIMARY KEY,
  message_id TEXT,
  template_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT,
  provider_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS email_send_log_message ON email_send_log (message_id, status);
CREATE INDEX IF NOT EXISTS email_send_log_recipient ON email_send_log (recipient_email, created_at);
