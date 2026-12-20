import type { Env } from "../env";
import { toBool } from "../lib/db";
import { errorMessage, json } from "../lib/http";

// Journal post listing, read from the Notion-synced cache.
export async function fetchBlogPosts(_request: Request, env: Env): Promise<Response> {
  try {
    const { results } = await env.DB.prepare(
      "SELECT * FROM blog_posts_cache ORDER BY published_date DESC",
    ).all<Record<string, any>>();

    const posts = results.map((row) => ({
      id: row.notion_id,
      slug: row.slug,
      title: row.title,
      description: row.description || "",
      intro: row.intro,
      headerImage: row.header_image_url,
      ogImage: row.og_image_url,
      readingTime: row.reading_time,
      theme: row.theme,
      publishedDate: row.published_date,
      featured: toBool(row.featured),
    }));

    return json({ posts });
  } catch (error) {
    console.error("Error fetching blog posts:", error);
    return json({ error: errorMessage(error), posts: [] }, 500);
  }
}
