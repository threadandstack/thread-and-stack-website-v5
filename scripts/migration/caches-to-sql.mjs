// One-off migration helper: turns JSON dumps of the old Supabase cache tables into SQL for D1.
// Usage: node scripts/migration/caches-to-sql.mjs <folder-with-json-dumps> [table ...] > seed.sql
// The dumps hold site content only. Keep them outside the repo.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Usage: node scripts/migration/caches-to-sql.mjs <folder-with-json-dumps>");
  process.exit(1);
}

const DEFAULT_TABLES = [
  "blog_posts_cache",
  "blog_content_cache",
  "build_updates_cache",
  "events_cache",
  "portfolio_listing_cache",
  "portfolio_content_cache",
];

const quote = (value) => {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value) || typeof value === "object") value = JSON.stringify(value);
  return `'${String(value).replace(/'/g, "''")}'`;
};

const TABLES = process.argv.length > 3 ? process.argv.slice(3) : DEFAULT_TABLES;

for (const table of TABLES) {
  const file = join(dir, `${table}.json`);
  if (!existsSync(file)) continue;
  const rows = JSON.parse(readFileSync(file, "utf8"));
  for (const row of rows) {
    const columns = Object.keys(row);
    console.log(
      `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((c) => quote(row[c])).join(", ")});`,
    );
  }
}
