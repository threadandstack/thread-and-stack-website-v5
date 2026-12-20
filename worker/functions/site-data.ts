import type { Env } from "../env";
import { hydrate } from "../lib/db";
import { errorMessage, json, readBody } from "../lib/http";

// ----- Page SEO (public read) ------------------------------------------------------------

export async function fetchPageSeo(request: Request, env: Env): Promise<Response> {
  const body = await readBody<{ path?: unknown }>(request);
  const path = typeof body.path === "string" ? body.path.slice(0, 300) : "";
  if (!path) return json({ error: "path is required" }, 400);
  const row = await env.DB.prepare("SELECT * FROM page_seo WHERE page_path = ? LIMIT 1").bind(path).first<Record<string, unknown>>();
  return json({ seo: row ? hydrate(row, { arrays: ["keywords"], booleans: ["no_index", "no_follow"] }) : null });
}

// ----- Fiction favourites (public read and add) ------------------------------------------

export async function fictionFavorites(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<Record<string, unknown>>(request);
    const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

    if (body.action === "count") {
      const clusterKey = text(body.clusterKey, 300);
      const row = await env.DB.prepare("SELECT count(*) AS n FROM fiction_favorites WHERE cluster_key = ?").bind(clusterKey).first<{ n: number }>();
      return json({ count: row?.n ?? 0 });
    }

    if (body.action === "add") {
      const answer = text(body.answer, 200);
      if (!answer) return json({ error: "answer is required" }, 400);
      const favorite = {
        id: crypto.randomUUID(),
        answer,
        enriched_answer: text(body.enrichedAnswer, 300) || null,
        emojis: text(body.emojis, 40) || null,
        cluster_key: text(body.clusterKey, 300) || null,
        genre: null,
        created_at: new Date().toISOString(),
      };
      await env.DB.prepare(
        "INSERT INTO fiction_favorites (id, answer, enriched_answer, emojis, cluster_key, genre, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(favorite.id, favorite.answer, favorite.enriched_answer, favorite.emojis, favorite.cluster_key, favorite.genre, favorite.created_at)
        .run();
      return json({ favorite });
    }

    const { results } = await env.DB.prepare(
      "SELECT id, answer, enriched_answer, emojis, cluster_key, genre, created_at FROM fiction_favorites ORDER BY created_at DESC",
    ).all();
    return json({ favorites: results });
  } catch (error) {
    console.error("fiction-favorites error", error);
    return json({ error: errorMessage(error) }, 500);
  }
}

// The AI enrichment for Fiction Favourites was retired before the move; these answer as they did then.
export async function fictionRetired(): Promise<Response> {
  return json({ error: "Fiction Favourites is no longer available." }, 410);
}

// ----- Portfolio password ---------------------------------------------------------------

export async function verifyPortfolioPassword(request: Request, env: Env): Promise<Response> {
  const body = await readBody<{ password?: unknown; portfolio?: unknown; userAgent?: unknown }>(request);
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) return json({ error: "Password is required" }, 400);

  // An optional master password, kept as a secret.
  if (env.PORTFOLIO_PASSWORD && password === env.PORTFOLIO_PASSWORD) return json({ valid: true, label: "master" });

  try {
    const code = await env.DB.prepare("SELECT id, label FROM portfolio_access_codes WHERE code = ? AND active = 1 LIMIT 1")
      .bind(password.trim())
      .first<{ id: string; label: string | null }>();
    if (!code) return json({ valid: false });

    await env.DB.prepare("INSERT INTO portfolio_access_logs (id, code_id, portfolio, user_agent) VALUES (?, ?, ?, ?)")
      .bind(
        crypto.randomUUID(),
        code.id,
        typeof body.portfolio === "string" ? body.portfolio.slice(0, 100) : "unknown",
        typeof body.userAgent === "string" ? body.userAgent.slice(0, 400) : null,
      )
      .run();
    return json({ valid: true, label: code.label });
  } catch (error) {
    console.error("verify-portfolio-password error", error);
    return json({ error: "Internal error" }, 500);
  }
}
