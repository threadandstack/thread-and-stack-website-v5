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
