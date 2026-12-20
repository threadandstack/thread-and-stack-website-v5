import type { Env } from "../env";
import { MEDIA_PLACEHOLDER } from "../media";

// TEMPORARY bridge for the move off Lovable.
// Until the Notion syncs run here, copy the public content caches from the old Lovable
// (Supabase) backend into D1 on a schedule, so this site shows the same content as the live one.
// Remove this file, its cron trigger and the LOVABLE_* vars once the Notion syncs are ported.

// Bump when the way rows are stored changes, so every table is rewritten once.
const MIRROR_VERSION = "2";
// Stay well inside the per-run request allowance: copy at most this many new media files per table.
const MAX_MEDIA_COPIES = 6;

type TableSpec = { table: string; key: string; arrays?: string[]; booleans?: string[] };

const TABLES: TableSpec[] = [
  { table: "blog_posts_cache", key: "notion_id", booleans: ["featured"] },
  { table: "blog_content_cache", key: "notion_id" },
  { table: "build_updates_cache", key: "notion_id", arrays: ["change_types"], booleans: ["featured"] },
  { table: "events_cache", key: "notion_id", arrays: ["topics"], booleans: ["featured"] },
  { table: "portfolio_listing_cache", key: "notion_page_id", arrays: ["tags"], booleans: ["has_nda"] },
  { table: "portfolio_content_cache", key: "notion_page_id", arrays: ["tags"] },
];

// Returns, per table, how many rows were rewritten (0 when the content had not changed).
export async function mirrorFromLovable(env: Env): Promise<Record<string, number | string>> {
  const summary: Record<string, number | string> = {};
  if (!env.LOVABLE_SUPABASE_URL || !env.LOVABLE_SUPABASE_PUBLISHABLE_KEY) {
    return { skipped: "Lovable backend details are not configured" };
  }

  for (const spec of TABLES) {
    try {
      summary[spec.table] = await mirrorTable(env, spec);
    } catch (error) {
      console.error(`Mirror failed for ${spec.table}:`, error);
      summary[spec.table] = `failed: ${error instanceof Error ? error.message : "unknown error"}`;
    }
  }
  // Note when the mirror last ran, whether or not anything changed.
  await env.DB.prepare(
    "INSERT OR REPLACE INTO mirror_state (table_name, content_hash, updated_at) VALUES ('__last_run', ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
  )
    .bind(JSON.stringify(summary))
    .run();
  return summary;
}

async function mirrorTable(env: Env, spec: TableSpec): Promise<number> {
  const key = env.LOVABLE_SUPABASE_PUBLISHABLE_KEY ?? "";
  const response = await fetch(`${env.LOVABLE_SUPABASE_URL}/rest/v1/${spec.table}?select=*`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const rows = (await response.json()) as Record<string, unknown>[];
  if (!Array.isArray(rows)) throw new Error("Unexpected response");

  // An empty answer is far more likely to be a fault than a real wipe, so keep what we have.
  if (rows.length === 0) return 0;

  // The old backend re-stamps synced_at every few minutes even when nothing changed.
  // Fingerprint the content without it and skip the write when it matches the last copy.
  const hash = `${MIRROR_VERSION}:${await fingerprint(rows)}`;
  const previous = await env.DB.prepare("SELECT content_hash FROM mirror_state WHERE table_name = ?")
    .bind(spec.table)
    .first<{ content_hash: string }>();
  if (previous?.content_hash === hash) return 0;

  // Media: make sure every referenced file is in R2, then point the content at our own copy.
  const oldMediaBase = `${env.LOVABLE_SUPABASE_URL}/storage/v1/object/public/notion-media/`;
  const allCopied = await copyMissingMedia(env, rows, oldMediaBase);

  const statements: D1PreparedStatement[] = [];
  for (const source of rows) {
    const row = repointMedia(source, oldMediaBase);
    const columns = Object.keys(row);
    const values = columns.map((column) => toD1(row[column], spec, column));
    statements.push(
      env.DB.prepare(
        `INSERT OR REPLACE INTO ${spec.table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
      ).bind(...values),
    );
  }

  // Drop rows that no longer exist at the source (unpublished or deleted in Notion).
  const keys = rows.map((row) => String(row[spec.key]));
  statements.push(
    env.DB.prepare(
      `DELETE FROM ${spec.table} WHERE ${spec.key} NOT IN (SELECT value FROM json_each(?))`,
    ).bind(JSON.stringify(keys)),
  );

  // Only record the fingerprint once every file is across; otherwise the next run carries on copying.
  if (allCopied) {
    statements.push(
      env.DB.prepare(
        "INSERT OR REPLACE INTO mirror_state (table_name, content_hash, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
      ).bind(spec.table, hash),
    );
  }

  await env.DB.batch(statements);
  return rows.length;
}

/** Copies media the rows refer to that R2 does not hold yet. Returns false if some are still to do. */
async function copyMissingMedia(env: Env, rows: Record<string, unknown>[], oldMediaBase: string): Promise<boolean> {
  const escaped = oldMediaBase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`${escaped}([^"'\\s<>)\\\\]+)`, "g");
  const keys = new Set<string>();
  for (const match of JSON.stringify(rows).matchAll(pattern)) keys.add(decodeURIComponent(match[1].split("?")[0]));

  let copied = 0;
  for (const key of keys) {
    if (await env.MEDIA.head(key)) continue;
    if (copied >= MAX_MEDIA_COPIES) return false;
    const response = await fetch(oldMediaBase + key.split("/").map(encodeURIComponent).join("/"));
    if (!response.ok || !response.body) {
      console.error(`Media not found at the old backend: ${key} (${response.status})`);
      continue;
    }
    await env.MEDIA.put(key, response.body, {
      httpMetadata: { contentType: response.headers.get("Content-Type") ?? undefined },
    });
    copied++;
  }
  return true;
}

/** Rewrites old-backend media addresses in every text value to the placeholder for our own copy. */
function repointMedia(row: Record<string, unknown>, oldMediaBase: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = typeof value === "string" ? value.split(oldMediaBase).join(MEDIA_PLACEHOLDER) : value;
  }
  return out;
}

async function fingerprint(rows: Record<string, unknown>[]): Promise<string> {
  const stable = rows
    .map((row) => {
      const { synced_at: _syncedAt, ...rest } = row;
      return JSON.stringify(rest, Object.keys(rest).sort());
    })
    .sort()
    .join("\n");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stable));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toD1(value: unknown, spec: TableSpec, column: string): string | number | null {
  if (value === null || value === undefined) return null;
  if (spec.booleans?.includes(column)) return value ? 1 : 0;
  if (spec.arrays?.includes(column) || typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  return value as string | number;
}
