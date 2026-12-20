import type { Env } from "./env";
import { functions } from "./functions";
import { writeLeadToNotion } from "./functions/sync-lead-to-notion";
import { writeBookingToNotion } from "./lib/bookings";
import { retryPendingSubmissions } from "./lib/form-outbox";
import { errorMessage, json } from "./lib/http";
import { serveMedia, withMediaUrls } from "./media";
import { mirrorFromLovable } from "./sync/mirror-from-lovable";

// The Worker handles /api/* and /media/*. Everything else is the static site in dist/.
export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);

    const match = url.pathname.match(/^\/api\/fn\/([a-z0-9-]+)\/?$/);
    if (match) {
      const handler = functions[match[1]];
      if (!handler) return json({ error: `Unknown function: ${match[1]}` }, 404);
      if (request.method !== "GET" && request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405);
      }
      try {
        await seedIfEmpty(env);
        return await withMediaUrls(await handler(request, env, ctx), url.origin);
      } catch (error) {
        console.error(`Function ${match[1]} failed:`, error);
        return json({ error: errorMessage(error) }, 500);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);

    if (url.pathname.startsWith("/media/")) {
      return serveMedia(request, env, decodeURIComponent(url.pathname.slice("/media/".length)));
    }

    return env.ASSETS.fetch(request);
  },

  // Runs on the cron schedule in wrangler.jsonc.
  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(
      mirrorFromLovable(env).then((summary) => console.log("Content mirror:", JSON.stringify(summary))),
    );
    ctx.waitUntil(
      retryPendingSubmissions(env, { lead: writeLeadToNotion, booking: writeBookingToNotion }).then((summary) =>
        console.log("Form retries:", JSON.stringify(summary)),
      ),
    );
  },
} satisfies ExportedHandler<Env>;

// TEMPORARY: on a brand-new database, copy the content across straight away instead of
// waiting for the first scheduled run. Goes when the content mirror goes.
async function seedIfEmpty(env: Env): Promise<void> {
  const seeded = await env.DB.prepare("SELECT 1 FROM mirror_state LIMIT 1").first();
  if (!seeded) await mirrorFromLovable(env);
}
