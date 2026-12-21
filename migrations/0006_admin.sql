-- Admin sign-in. There are no passwords: an admin asks for a sign-in link by email.
-- Who counts as an admin is the ADMIN_EMAILS secret in Cloudflare, not a table here.
-- Only hashes of tokens are stored, so a copy of this database cannot be used to sign in.

-- One-time sign-in links, valid for a few minutes.
CREATE TABLE IF NOT EXISTS admin_login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS admin_login_tokens_email ON admin_login_tokens (email, created_at);

-- Signed-in browsers.
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
