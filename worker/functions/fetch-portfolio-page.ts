import type { Env } from "../env";
import { parseArray } from "../lib/db";
import { errorMessage, json, readBody } from "../lib/http";
import { forwardToOldBackend } from "../lib/old-backend";

// One portfolio page by Notion page id, from the Notion-synced cache.
export async function fetchPortfolioPage(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<{ page_id?: unknown; force?: unknown }>(request);
    const pageId = typeof body.page_id === "string" ? body.page_id : "";
    const force = body.force === true;

    if (!pageId) return json({ error: "page_id is required" }, 400);

    if (!force) {
      const cached = await env.DB.prepare(
        "SELECT * FROM portfolio_content_cache WHERE notion_page_id = ? LIMIT 1",
      )
        .bind(pageId)
        .first<Record<string, any>>();

      if (cached) {
        return json({
          page: {
            name: cached.name,
            html: cached.html_content,
            coverImage: cached.cover_image,
            tags: parseArray(cached.tags),
            monthYear: cached.month_year,
          },
        });
      }
    }

    // Not cached, or a forced refresh: the old backend renders it live from Notion for now.
    return forwardToOldBackend(env, "fetch-portfolio-page", { page_id: pageId, force });
  } catch (error) {
    console.error("Error fetching portfolio page:", error);
    return json({ error: errorMessage(error) }, 500);
  }
}
