import type { Env } from "../env";
import { parseArray, toBool } from "../lib/db";
import { errorMessage, json, readBody } from "../lib/http";

const LIST_COLUMNS =
  "id, notion_id, slug, title, summary, cover_image_url, og_image_url, role, format, start_date, end_date, location, venue, organiser, topics, event_url, slides_url, recording_url, featured";

// Events listing, or one event with its page content when a slug is given.
export async function fetchEvents(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<{ slug?: unknown }>(request);
    const slug = typeof body.slug === "string" && body.slug.length <= 200 ? body.slug : null;

    if (slug) {
      const row = await env.DB.prepare("SELECT * FROM events_cache WHERE slug = ? LIMIT 1")
        .bind(slug)
        .first<Record<string, any>>();
      return json({ event: row ? mapEvent(row, true) : null });
    }

    const { results } = await env.DB.prepare(
      `SELECT ${LIST_COLUMNS} FROM events_cache ORDER BY start_date DESC`,
    ).all<Record<string, any>>();
    return json({ events: results.map((row) => mapEvent(row, false)) });
  } catch (error) {
    console.error("Error fetching events:", error);
    return json({ error: errorMessage(error), events: [] }, 500);
  }
}

function mapEvent(row: Record<string, any>, withContent: boolean) {
  const base = {
    id: row.notion_id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    coverImage: row.cover_image_url,
    ogImage: row.og_image_url || null,
    role: row.role,
    format: row.format,
    startDate: row.start_date,
    endDate: row.end_date,
    location: row.location,
    venue: row.venue,
    organiser: row.organiser,
    topics: parseArray(row.topics),
    eventUrl: row.event_url,
    slidesUrl: row.slides_url,
    recordingUrl: row.recording_url,
    featured: toBool(row.featured),
  };
  return withContent ? { ...base, htmlContent: row.html_content } : base;
}
