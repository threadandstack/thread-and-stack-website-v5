import type { Env } from "../env";
import { hydrate } from "../lib/db";
import { errorMessage, json, readBody } from "../lib/http";

// Build-in-public updates. Without a slug: every update, without page content unless asked.
// With a slug: every update for that build (or the single update with that slug), with content.
// Rows keep their database column names, which is what the Builds pages already use.
export async function fetchBuilds(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<{ slug?: unknown; withContent?: unknown }>(request);
    const slug = typeof body.slug === "string" && body.slug.length <= 200 ? body.slug : null;
    const order = "ORDER BY published_date IS NULL, published_date DESC, last_edited_time IS NULL, last_edited_time DESC";

    const statement = slug
      ? env.DB.prepare(`SELECT * FROM build_updates_cache WHERE build_slug = ?1 OR slug = ?1 ${order}`).bind(slug)
      : env.DB.prepare(`SELECT * FROM build_updates_cache ${order}`);

    const { results } = await statement.all<Record<string, any>>();
    const updates = results.map((row) => {
      const out = hydrate(row, { arrays: ["change_types"], booleans: ["featured"] });
      if (!slug && body.withContent !== true) delete (out as Record<string, unknown>).html_content;
      return out;
    });

    return json({ updates });
  } catch (error) {
    console.error("Error fetching builds:", error);
    return json({ error: errorMessage(error), updates: [] }, 500);
  }
}
