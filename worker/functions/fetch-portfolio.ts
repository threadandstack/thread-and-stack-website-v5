import type { Env } from "../env";
import { parseArray, toBool } from "../lib/db";
import { errorMessage, json, readBody } from "../lib/http";

// Portfolio listing for one Notion database, optionally filtered by tags.
export async function fetchPortfolio(request: Request, env: Env): Promise<Response> {
  try {
    const { database_id, tags } = await readBody<{ database_id?: unknown; tags?: unknown }>(request);

    if (!database_id || typeof database_id !== "string") {
      return json({ error: "database_id is required" }, 400);
    }

    const { results } = await env.DB.prepare(
      "SELECT * FROM portfolio_listing_cache WHERE database_id = ? ORDER BY date IS NULL, date DESC",
    )
      .bind(database_id)
      .all<Record<string, any>>();

    let items = results.map((item) => ({
      id: item.notion_page_id,
      name: item.name,
      tags: parseArray(item.tags),
      text: item.text || "",
      monthYear: item.month_year || "",
      date: item.date,
      coverImage: item.cover_image,
      hasNda: toBool(item.has_nda),
    }));

    if (Array.isArray(tags) && tags.length > 0) {
      items = items.filter((item) => item.tags.some((t) => tags.includes(t)));
    }

    // "Not Ready" items never appear on the site.
    items = items.filter((item) => !item.tags.includes("Not Ready"));

    return json({ items });
  } catch (error) {
    console.error("Error fetching portfolio:", error);
    return json({ error: errorMessage(error), items: [] }, 500);
  }
}
