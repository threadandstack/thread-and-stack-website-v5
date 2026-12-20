import type { Env } from "./env";

// Serves images and videos copied out of Notion, from R2, at /media/<key>.
// Notion's own file links expire after about an hour, which is why the site keeps copies.
export async function serveMedia(request: Request, env: Env, key: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  const object = await env.MEDIA.get(key, { range: request.headers, onlyIf: request.headers });
  if (!object) return new Response("Not found", { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  // Files can be replaced when a page is re-synced, so cache for a day and revalidate after.
  headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");

  // No body means the browser's cached copy is still current.
  if (!("body" in object)) return new Response(null, { status: 304, headers });

  const range = object.range as { offset?: number; length?: number } | undefined;
  if (request.headers.has("Range") && range && range.offset !== undefined && range.length !== undefined) {
    headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
    headers.set("Content-Length", String(range.length));
    return new Response(request.method === "HEAD" ? null : object.body, { status: 206, headers });
  }

  headers.set("Content-Length", String(object.size));
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}

// Stored content refers to media as "__MEDIA__/<key>" so it is not tied to one address.
// API responses swap that for the address the request came in on, so the same data works
// on the preview address and on threadandstack.com.
export const MEDIA_PLACEHOLDER = "__MEDIA__/";

export async function withMediaUrls(response: Response, origin: string): Promise<Response> {
  if (!(response.headers.get("Content-Type") ?? "").includes("application/json")) return response;
  const text = await response.text();
  const body = text.includes(MEDIA_PLACEHOLDER) ? text.replaceAll(MEDIA_PLACEHOLDER, `${origin}/media/`) : text;
  return new Response(body, { status: response.status, headers: response.headers });
}
