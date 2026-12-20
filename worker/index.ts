import type { Env } from "./env";
import { functions } from "./functions";
import { writeSubscriberToNotion } from "./functions/subscribe-newsletter";
import { writeLeadToNotion } from "./functions/sync-lead-to-notion";
import { writeBookingToNotion } from "./lib/bookings";
import { retryPendingSubmissions } from "./lib/form-outbox";
import { errorMessage, json } from "./lib/http";
import { serveMedia, withMediaUrls } from "./media";
import { runSync, SYNC_BY_CRON } from "./sync/schedule";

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

  // Runs on the cron schedule in wrangler.jsonc. Each cron line maps to one Notion sync.
  async scheduled(controller, env, ctx): Promise<void> {
    const sync = SYNC_BY_CRON[controller.cron];
    if (sync) ctx.waitUntil(runSync(env, sync));

    // Retry any form submissions or bookings that have not reached Notion yet.
    if (controller.cron === "*/5 * * * *") {
      ctx.waitUntil(
        retryPendingSubmissions(env, { lead: writeLeadToNotion, booking: writeBookingToNotion, newsletter: writeSubscriberToNotion }).then((summary) =>
          console.log("Form retries:", JSON.stringify(summary)),
        ),
      );
    }
  },
} satisfies ExportedHandler<Env>;
