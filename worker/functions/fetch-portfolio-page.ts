import type { Env } from "../env";
import { parseArray } from "../lib/db";
import { errorMessage, json, readBody } from "../lib/http";
import { catchUp } from "../sync/schedule";

// One portfolio page by Notion page id, from the Notion-synced cache.
export async function fetchPortfolioPage(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<{ page_id?: unknown; force?: unknown }>(request);
    const pageId = typeof body.page_id === "string" ? body.page_id : "";
    const force = body.force === true;

    if (!pageId) return json({ error: "page_id is required" }, 400);

    const read = () =>
      env.DB.prepare("SELECT * FROM portfolio_content_cache WHERE notion_page_id = ? LIMIT 1")
        .bind(pageId)
        .first<Record<string, any>>();

    // A forced refresh, or a page not cached yet: pick up recent Notion edits first, then read.
    let cached = force ? null : await read();
    if (!cached) {
      await catchUp(env, "portfolio");
      cached = await read();
    }
    if (!cached) return json({ error: "Page not found" }, 404);

    return json({
      page: {
        name: cached.name,
        html: cached.html_content,
        coverImage: cached.cover_image,
        tags: parseArray(cached.tags),
        monthYear: cached.month_year,
      },
    });
  } catch (error) {
    console.error("Error fetching portfolio page:", error);
    return json({ error: errorMessage(error) }, 500);
  }
}
