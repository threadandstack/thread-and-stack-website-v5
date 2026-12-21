import type { Env } from "../env";
import { errorMessage, json, readBody } from "../lib/http";
import { catchUp } from "../sync/schedule";

// One journal article by slug, from the Notion-synced cache.
export async function fetchBlogPost(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<{ slug?: unknown }>(request);
    const slug = typeof body.slug === "string" ? body.slug : "";
    if (!slug) throw new Error("Slug is required");

    const read = () =>
      env.DB.prepare("SELECT * FROM blog_content_cache WHERE slug = ? LIMIT 1").bind(slug).first<Record<string, any>>();

    // Not cached yet (a post published in the last few minutes): pick up recent Notion edits and look again.
    let cached = await read();
    if (!cached && (await catchUp(env, "journal"))) cached = await read();
    if (!cached) return json({ error: "Post not found" }, 404);

    return json({
      post: {
        title: cached.title,
        description: cached.description || "",
        headerImage: cached.header_image_url,
        ogImage: cached.og_image_url,
        content: cached.html_content,
        readingTime: cached.reading_time,
        theme: cached.theme,
        lastEditedTime: cached.synced_at,
      },
    });
  } catch (error) {
    console.error("Error fetching blog post:", error);
    return json({ error: errorMessage(error) }, 500);
  }
}
