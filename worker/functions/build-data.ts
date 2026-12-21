import type { Env } from "../env";
import { json } from "../lib/http";

// What the build scripts (sitemap, llms-full.txt, prerendered pages) need about published journal
// posts. Read at build time from the live site, so a build never depends on anything but itself.
const TABLES: Record<string, string> = {
  blog_posts_cache: "slug, title, published_date, synced_at, header_image_url, og_image_url",
  blog_content_cache: "slug, title, description, html_content, reading_time, synced_at",
};

export async function buildData(request: Request, env: Env): Promise<Response> {
  const table = new URL(request.url).searchParams.get("table") ?? "";
  const columns = TABLES[table];
  if (!columns) return json({ error: "Unknown table" }, 400);
  const { results } = await env.DB.prepare(`SELECT ${columns} FROM ${table}`).all();
  return json(results);
}
