-- Bookings and payments. This holds checkout state while a payment is in progress, which Notion
-- cannot do. Once a live booking is paid it is written to the Bookings database in Notion,
-- which is the record. Amounts are in pence.
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'live',            -- 'live' or 'sandbox' (Stripe test mode)
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role_org TEXT,
  focus TEXT,
  source TEXT,
  variant TEXT,                                  -- NULL for AI Power Hour / Stack Diagnostic
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  coupon_code TEXT,
  discount_amount INTEGER,
  consent_given INTEGER NOT NULL DEFAULT 0,
  stripe_session_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  amount_paid INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS bookings_status ON bookings (status, created_at);

-- One row per paid use of a coupon, used to enforce each coupon's limit.
CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  stripe_session_id TEXT NOT NULL UNIQUE,
  email TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS coupon_redemptions_code ON coupon_redemptions (code);
