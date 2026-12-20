-- Content caches: copies of Notion content so pages render fast.
-- Notion is the source of truth; these tables are rebuilt by the scheduled syncs.
-- Arrays are stored as JSON text, booleans as 0/1, dates and times as ISO text.

CREATE TABLE IF NOT EXISTS blog_posts_cache (
  id TEXT PRIMARY KEY,
  notion_id TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  intro TEXT,
  header_image_url TEXT,
  og_image_url TEXT,
  reading_time TEXT,
  theme TEXT,
  published_date TEXT,
  featured INTEGER DEFAULT 0,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS blog_posts_cache_slug ON blog_posts_cache (slug);

CREATE TABLE IF NOT EXISTS blog_content_cache (
  id TEXT PRIMARY KEY,
  notion_id TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  html_content TEXT NOT NULL,
  header_image_url TEXT,
  og_image_url TEXT,
  description TEXT,
  reading_time TEXT,
  theme TEXT,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS blog_content_cache_slug ON blog_content_cache (slug);

CREATE TABLE IF NOT EXISTS build_updates_cache (
  id TEXT PRIMARY KEY,
  notion_id TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  build_name TEXT,
  build_slug TEXT,
  build_description TEXT,
  version TEXT,
  release_type TEXT,
  change_types TEXT NOT NULL DEFAULT '[]',
  changelog TEXT,
  description TEXT,
  intro TEXT,
  html_content TEXT NOT NULL DEFAULT '',
  header_image_url TEXT,
  og_image_url TEXT,
  reading_time TEXT,
  theme TEXT,
  published_date TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  last_edited_time TEXT,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS build_updates_cache_slug ON build_updates_cache (slug);
CREATE INDEX IF NOT EXISTS build_updates_cache_build_slug ON build_updates_cache (build_slug);

CREATE TABLE IF NOT EXISTS events_cache (
  id TEXT PRIMARY KEY,
  notion_id TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT,
  html_content TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT,
  og_image_url TEXT,
  role TEXT,
  format TEXT,
  start_date TEXT,
  end_date TEXT,
  location TEXT,
  venue TEXT,
  organiser TEXT,
  topics TEXT NOT NULL DEFAULT '[]',
  event_url TEXT,
  slides_url TEXT,
  recording_url TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  last_edited_time TEXT,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS events_cache_slug ON events_cache (slug);

CREATE TABLE IF NOT EXISTS portfolio_listing_cache (
  id TEXT PRIMARY KEY,
  database_id TEXT NOT NULL,
  notion_page_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tags TEXT DEFAULT '[]',
  text TEXT,
  month_year TEXT,
  date TEXT,
  cover_image TEXT,
  has_nda INTEGER NOT NULL DEFAULT 0,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS portfolio_listing_cache_database ON portfolio_listing_cache (database_id);

CREATE TABLE IF NOT EXISTS portfolio_content_cache (
  id TEXT PRIMARY KEY,
  notion_page_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  html_content TEXT NOT NULL,
  cover_image TEXT,
  tags TEXT DEFAULT '[]',
  month_year TEXT,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sync_metadata (
  sync_type TEXT PRIMARY KEY,
  last_synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- TEMPORARY, used only by the content mirror from the old Lovable backend:
-- a fingerprint of what was last copied per table, so unchanged content is not rewritten.
CREATE TABLE IF NOT EXISTS mirror_state (
  table_name TEXT PRIMARY KEY,
  content_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
