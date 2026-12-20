import type { Env } from "../env";
import { json } from "../lib/http";

// GET checks an unsubscribe token (the /unsubscribe page calls this on load).
// POST unsubscribes: from the page's button, or from a mail app's one-click unsubscribe.
export async function handleEmailUnsubscribe(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  let token = url.searchParams.get("token");

  if (request.method === "POST") {
    const contentType = request.headers.get("Content-Type") ?? "";
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const params = new URLSearchParams(await request.text());
      // A one-click unsubscribe carries the token in the address; a form may carry it in the body.
      if (!params.get("List-Unsubscribe") && params.get("token")) token = params.get("token");
    } else {
      const body = (await request.json().catch(() => ({}))) as { token?: string };
      if (body.token) token = body.token;
    }
  }

  if (!token) return json({ error: "Token is required" }, 400);

  const record = await env.DB.prepare("SELECT email, used_at FROM email_unsubscribe_tokens WHERE token = ?")
    .bind(token)
    .first<{ email: string; used_at: string | null }>();
  if (!record) return json({ error: "Invalid or expired token" }, 404);
  if (record.used_at) return json({ valid: false, reason: "already_unsubscribed" });
  if (request.method === "GET") return json({ valid: true });

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE email_unsubscribe_tokens SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE token = ? AND used_at IS NULL",
    ).bind(token),
    env.DB.prepare("INSERT OR IGNORE INTO suppressed_emails (email, reason) VALUES (?, 'unsubscribe')").bind(
      record.email.toLowerCase(),
    ),
  ]);
  return json({ success: true });
}
