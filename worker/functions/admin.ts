import type { Env } from "../env";
import { adminEmails, currentAdmin, randomToken, sameOrigin, sessionCookie, sessionToken, sha256, SESSION_DAYS } from "../lib/admin";
import { hydrate } from "../lib/db";
import { sendTransactionalEmail } from "../lib/email";
import { errorMessage, json, readBody } from "../lib/http";
import { MEDIA_PLACEHOLDER } from "../media";

const LINK_MINUTES = 15;
const LINKS_PER_HOUR = 5;

const isoIn = (ms: number) => new Date(Date.now() + ms).toISOString();
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// ----- Sign-in ---------------------------------------------------------------------------

/**
 * Emails a one-time sign-in link, if the address is an admin's.
 * The answer is the same either way, so it cannot be used to find out who the admins are.
 */
export async function adminLogin(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  const email = text((await readBody(request)).email, 255).toLowerCase();
  const origin = new URL(request.url).origin;

  if (email && adminEmails(env).includes(email)) {
    ctx.waitUntil(
      (async () => {
        const now = new Date().toISOString();
        await env.DB.batch([
          env.DB.prepare("DELETE FROM admin_login_tokens WHERE expires_at < ?").bind(isoIn(-24 * 60 * 60 * 1000)),
          env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").bind(now),
        ]);
        const recent = await env.DB.prepare("SELECT count(*) AS n FROM admin_login_tokens WHERE email = ? AND created_at > ?")
          .bind(email, isoIn(-60 * 60 * 1000))
          .first<{ n: number }>();
        if ((recent?.n ?? 0) >= LINKS_PER_HOUR) return console.warn("Admin sign-in: too many links requested this hour");

        const token = randomToken();
        await env.DB.prepare("INSERT INTO admin_login_tokens (token_hash, email, created_at, expires_at) VALUES (?, ?, ?, ?)")
          .bind(await sha256(token), email, now, isoIn(LINK_MINUTES * 60 * 1000))
          .run();
        const link = `${origin}/admin/login?token=${token}`;
        const sent = await sendTransactionalEmail(env, {
          templateName: "admin-login-link",
          recipientEmail: email,
          templateData: { link, minutes: LINK_MINUTES },
          skipDailyLimit: true,
        });
        if (!sent.ok) console.error("Admin sign-in email was not sent:", sent.status, sent.error ?? "");
        // On a developer's own machine there is no email key, so show the link in the terminal instead.
        if (!sent.ok && new URL(request.url).hostname === "localhost") console.log("Local sign-in link:", link);
      })().catch((error) => console.error("Admin sign-in failed:", error)),
    );
  }
  return json({ ok: true });
}

/** Exchanges a sign-in link's token for a signed-in browser. A token works once. */
export async function adminVerify(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  const token = text((await readBody(request)).token, 200);
  if (!token) return json({ error: "This sign-in link is not valid." }, 400);

  const now = new Date().toISOString();
  const used = await env.DB.prepare(
    "UPDATE admin_login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING email",
  )
    .bind(now, await sha256(token), now)
    .first<{ email: string }>();
  if (!used || !adminEmails(env).includes(used.email)) {
    return json({ error: "This sign-in link has expired or was already used. Ask for a new one." }, 401);
  }

  const session = randomToken();
  await env.DB.prepare("INSERT INTO admin_sessions (token_hash, email, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(session), used.email, now, isoIn(SESSION_DAYS * 24 * 60 * 60 * 1000))
    .run();
  return json({ ok: true, email: used.email }, 200, { "Set-Cookie": sessionCookie(session) });
}

export async function adminSession(request: Request, env: Env): Promise<Response> {
  const email = await currentAdmin(request, env);
  return json({ user: email ? { email } : null }, 200, { "Cache-Control": "no-store" });
}

export async function adminLogout(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const token = sessionToken(request);
  if (token) await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(null) });
}

// ----- Page SEO editor -------------------------------------------------------------------

const SEO_TEXT_COLUMNS = [
  "page_title",
  "meta_description",
  "og_title",
  "og_description",
  "og_image_path",
  "twitter_title",
  "twitter_description",
  "twitter_image_path",
  "canonical_url",
  "featured_related_blog_slug",
] as const;
const SEO_IMAGE_COLUMNS = new Set<string>(["og_image_path", "twitter_image_path"]);

/** Uploaded images are stored without the site's address, so they keep working when the address changes. */
function storedImagePath(value: string, origin: string): string {
  const prefix = `${origin}/media/`;
  return value.startsWith(prefix) ? MEDIA_PLACEHOLDER + value.slice(prefix.length) : value;
}

export async function adminPageSeo(request: Request, env: Env): Promise<Response> {
  const body = await readBody<Record<string, any>>(request);
  const origin = new URL(request.url).origin;
  try {
    if (body.action === "save") {
      const entry = (body.entry ?? {}) as Record<string, unknown>;
      const pagePath = text(entry.page_path, 300);
      if (!pagePath) return json({ error: "Page path is required" }, 400);

      const values: Record<string, string | number | null> = { page_path: pagePath };
      for (const column of SEO_TEXT_COLUMNS) {
        const value = text(entry[column], 2000);
        values[column] = value ? (SEO_IMAGE_COLUMNS.has(column) ? storedImagePath(value, origin) : value) : null;
      }
      const keywords = Array.isArray(entry.keywords) ? entry.keywords.map((k) => text(k, 100)).filter(Boolean) : [];
      values.keywords = keywords.length ? JSON.stringify(keywords) : null;
      values.no_index = entry.no_index ? 1 : 0;
      values.no_follow = entry.no_follow ? 1 : 0;
      values.updated_at = new Date().toISOString();

      const columns = Object.keys(values);
      const id = text(body.id, 100);
      if (id) {
        await env.DB.prepare(`UPDATE page_seo SET ${columns.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`)
          .bind(...columns.map((c) => values[c]), id)
          .run();
      } else {
        await env.DB.prepare(
          `INSERT INTO page_seo (id, ${columns.join(", ")}) VALUES (?, ${columns.map(() => "?").join(", ")})`,
        )
          .bind(crypto.randomUUID(), ...columns.map((c) => values[c]))
          .run();
      }
      return json({ ok: true });
    }

    if (body.action === "set-image") {
      const id = text(body.id, 100);
      const path = text(body.og_image_path, 2000);
      if (!id || !path) return json({ error: "id and og_image_path are required" }, 400);
      await env.DB.prepare("UPDATE page_seo SET og_image_path = ?, updated_at = ? WHERE id = ?")
        .bind(storedImagePath(path, origin), new Date().toISOString(), id)
        .run();
      return json({ ok: true });
    }

    if (body.action === "delete") {
      const id = text(body.id, 100);
      if (!id) return json({ error: "id is required" }, 400);
      await env.DB.prepare("DELETE FROM page_seo WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }

    const { results } = await env.DB.prepare("SELECT * FROM page_seo ORDER BY page_path").all<Record<string, unknown>>();
    return json({ entries: results.map((row) => hydrate(row, { arrays: ["keywords"], booleans: ["no_index", "no_follow"] })) });
  } catch (error) {
    if (errorMessage(error).includes("UNIQUE")) return json({ error: "A page with this path already exists" }, 409);
    console.error("admin-page-seo error", error);
    return json({ error: errorMessage(error) }, 500);
  }
}

/** Stores an uploaded social-sharing image. The file is the request body; its name is in ?name=. */
export async function adminUploadImage(request: Request, env: Env): Promise<Response> {
  const contentType = request.headers.get("Content-Type") ?? "";
  if (!contentType.startsWith("image/")) return json({ error: "Please upload an image file" }, 400);
  const name = (new URL(request.url).searchParams.get("name") ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-.]+/, "")
    .slice(0, 150);
  if (!name) return json({ error: "A file name is required" }, 400);

  const data = await request.arrayBuffer();
  if (!data.byteLength) return json({ error: "The file is empty" }, 400);
  if (data.byteLength > 10 * 1024 * 1024) return json({ error: "Images must be under 10 MB" }, 413);

  const key = `og-images/${name}`;
  await env.MEDIA.put(key, data, { httpMetadata: { contentType } });
  return json({ url: `${MEDIA_PLACEHOLDER}${key}` });
}

// ----- Portfolio access codes ------------------------------------------------------------

export async function adminPortfolioAccess(request: Request, env: Env): Promise<Response> {
  const body = await readBody<Record<string, unknown>>(request);
  try {
    if (body.action === "add") {
      const code = text(body.code, 100);
      const label = text(body.label, 200);
      if (!code || !label) return json({ error: "A code and a label are both required" }, 400);
      await env.DB.prepare("INSERT INTO portfolio_access_codes (id, code, label, active, created_at) VALUES (?, ?, ?, 1, ?)")
        .bind(crypto.randomUUID(), code, label, new Date().toISOString())
        .run();
      return json({ ok: true });
    }
    if (body.action === "toggle") {
      const id = text(body.id, 100);
      if (!id) return json({ error: "id is required" }, 400);
      await env.DB.prepare("UPDATE portfolio_access_codes SET active = ? WHERE id = ?").bind(body.active ? 1 : 0, id).run();
      return json({ ok: true });
    }
    const [codes, logs] = await env.DB.batch<Record<string, unknown>>([
      env.DB.prepare("SELECT * FROM portfolio_access_codes ORDER BY created_at DESC"),
      env.DB.prepare("SELECT * FROM portfolio_access_logs ORDER BY created_at DESC LIMIT 1000"),
    ]);
    return json({
      codes: codes.results.map((row) => hydrate(row, { booleans: ["active"] })),
      logs: logs.results,
    });
  } catch (error) {
    if (errorMessage(error).includes("UNIQUE")) return json({ error: "That code already exists" }, 409);
    console.error("admin-portfolio-access error", error);
    return json({ error: errorMessage(error) }, 500);
  }
}

// ----- Analytics screen ------------------------------------------------------------------

/**
 * Carried over as it was: the old site's analytics screen showed made-up demo numbers, and so does this.
 * It is marked as demo data on the screen. Real analytics is a rebuild, not part of the move.
 */
export async function getAnalytics(request: Request): Promise<Response> {
  const { startDate, endDate } = await readBody<{ startDate?: string; endDate?: string }>(request);
  const start = new Date(startDate ?? "");
  const end = new Date(endDate ?? "");
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return json({ error: "startDate and endDate are required" }, 400);
  const daysDiff = Math.min(Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)), 400);

  const dailyData = [];
  for (let i = 0; i < daysDiff; i++) {
    const date = new Date(start);
    date.setDate(date.getDate() + i);
    const seed = date.getDate() + date.getMonth() * 31;
    dailyData.push({
      date: date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      visits: 10 + (seed % 15),
      sessions: 5 + (seed % 10),
    });
  }

  const totalVisits = dailyData.reduce((sum, d) => sum + d.visits, 0);
  const totalSessions = dailyData.reduce((sum, d) => sum + d.sessions, 0);
  const bounceRate = 25 + (daysDiff % 20);

  return json({
    visits: totalVisits,
    sessions: totalSessions,
    bounces: Math.round((bounceRate / 100) * totalSessions),
    bounceRate,
    pageviewsPerVisit: totalSessions ? parseFloat((totalVisits / totalSessions).toFixed(1)) : 0,
    avgSessionDuration: 120 + daysDiff * 5,
    topPages: [
      { path: "/", visits: Math.floor(totalVisits * 0.4) },
      { path: "/blog", visits: Math.floor(totalVisits * 0.2) },
      { path: "/about", visits: Math.floor(totalVisits * 0.15) },
      { path: "/how-i-work", visits: Math.floor(totalVisits * 0.12) },
      { path: "/sessions-and-sprints", visits: Math.floor(totalVisits * 0.08) },
    ],
    trafficSources: [
      { source: "Direct", visits: Math.floor(totalSessions * 0.65) },
      { source: "google.com", visits: Math.floor(totalSessions * 0.2) },
      { source: "linkedin.com", visits: Math.floor(totalSessions * 0.1) },
      { source: "twitter.com", visits: Math.floor(totalSessions * 0.05) },
    ],
    devices: [
      { device: "desktop", visits: Math.floor(totalSessions * 0.6) },
      { device: "mobile", visits: Math.floor(totalSessions * 0.35) },
      { device: "tablet", visits: Math.floor(totalSessions * 0.05) },
    ],
    countries: [
      { country: "GB", visits: Math.floor(totalSessions * 0.45) },
      { country: "US", visits: Math.floor(totalSessions * 0.3) },
      { country: "DE", visits: Math.floor(totalSessions * 0.1) },
      { country: "FR", visits: Math.floor(totalSessions * 0.08) },
      { country: "ES", visits: Math.floor(totalSessions * 0.07) },
    ],
    dailyData,
    _note: "Demo data - connect GA4 for real analytics",
  });
}
