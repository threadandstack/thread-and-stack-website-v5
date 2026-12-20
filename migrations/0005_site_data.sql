-- Small pieces of site data that are edited in the site's own admin screens or written by visitors.

-- Per-page SEO settings, edited in /admin/seo.
CREATE TABLE IF NOT EXISTS page_seo (
  id TEXT PRIMARY KEY,
  page_path TEXT NOT NULL UNIQUE,
  page_title TEXT,
  meta_description TEXT,
  og_title TEXT,
  og_description TEXT,
  og_image_path TEXT,
  twitter_title TEXT,
  twitter_description TEXT,
  twitter_image_path TEXT,
  canonical_url TEXT,
  keywords TEXT,                         -- JSON array
  no_index INTEGER NOT NULL DEFAULT 0,
  no_follow INTEGER NOT NULL DEFAULT 0,
  featured_related_blog_slug TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Visitors' favourite fiction, shown on the fiction pages.
CREATE TABLE IF NOT EXISTS fiction_favorites (
  id TEXT PRIMARY KEY,
  answer TEXT NOT NULL,
  enriched_answer TEXT,
  emojis TEXT,
  cluster_key TEXT,
  genre TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS fiction_favorites_cluster ON fiction_favorites (cluster_key);

-- Codes that unlock the private portfolio, managed in /admin/portfolio-access, and a log of their use.
CREATE TABLE IF NOT EXISTS portfolio_access_codes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  label TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS portfolio_access_logs (
  id TEXT PRIMARY KEY,
  code_id TEXT,
  portfolio TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
