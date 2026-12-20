import type { Env } from "../env";
import { errorMessage, json, readBody } from "../lib/http";
import { forwardToOldBackend } from "../lib/old-backend";

// One journal article by slug, from the Notion-synced cache.
export async function fetchBlogPost(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<{ slug?: unknown }>(request);
    const slug = typeof body.slug === "string" ? body.slug : "";
    if (!slug) throw new Error("Slug is required");

    const cached = await env.DB.prepare("SELECT * FROM blog_content_cache WHERE slug = ? LIMIT 1")
      .bind(slug)
      .first<Record<string, any>>();

    if (cached) {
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
    }

    // Not cached yet: the old backend renders it live from Notion until the Notion sync runs here.
    return forwardToOldBackend(env, "fetch-blog-post", { slug });
  } catch (error) {
    console.error("Error fetching blog post:", error);
    return json({ error: errorMessage(error) }, 500);
  }
}
