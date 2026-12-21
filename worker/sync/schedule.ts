import type { Env } from "../env";
import { syncBlogCache } from "./notion/sync-blog-cache";
import { syncBuildsCache } from "./notion/sync-builds-cache";
import { syncEventsCache } from "./notion/sync-events-cache";
import { syncPortfolioCache } from "./notion/sync-portfolio-cache";

type Sync = (request: Request, env: Env) => Promise<Response>;

// Each sync has its own cron line in wrangler.jsonc, a minute apart, so each gets a full
// allowance of time and requests and one slow sync cannot hold up the others.
export const SYNC_BY_CRON: Record<string, { name: string; run: Sync }> = {
  "*/5 * * * *": { name: "journal", run: syncBlogCache },
  "1-59/5 * * * *": { name: "builds", run: syncBuildsCache },
  "2-59/5 * * * *": { name: "portfolio", run: syncPortfolioCache },
  "3-59/5 * * * *": { name: "events", run: syncEventsCache },
};

/** Runs one sync. With no options it only picks up pages edited in Notion since the last run. */
export async function runSync(env: Env, sync: { name: string; run: Sync }, options: Record<string, unknown> = {}) {
  const started = Date.now();
  const response = await sync.run(
    new Request("https://internal/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options),
    }),
    env,
  );
  const result = await response.json().catch(() => ({}));
  console.log(`Notion sync (${sync.name}) ${response.ok ? "ok" : "FAILED"} in ${Date.now() - started}ms:`, JSON.stringify(result));
  return { ok: response.ok, result };
}

const SYNC_BY_NAME = Object.fromEntries(Object.values(SYNC_BY_CRON).map((sync) => [sync.name, sync]));
// What each sync calls itself in the sync_metadata table.
const SYNC_TYPE: Record<string, string> = { journal: "blog", builds: "builds", portfolio: "portfolio", events: "events" };

/**
 * For a page that is asked for but not in the cache yet: picks up anything edited in Notion since
 * the last run, so the caller can look again. At most once a minute per sync, however many people
 * ask, so a made-up address cannot be used to hammer Notion.
 */
export async function catchUp(env: Env, name: "journal" | "builds" | "portfolio" | "events"): Promise<boolean> {
  const row = await env.DB.prepare("SELECT last_synced_at FROM sync_metadata WHERE sync_type = ?")
    .bind(SYNC_TYPE[name])
    .first<{ last_synced_at: string }>();
  const last = row ? new Date(row.last_synced_at).getTime() : 0;
  if (Date.now() - last < 60_000) return false;
  const { ok } = await runSync(env, SYNC_BY_NAME[name]);
  return ok;
}
