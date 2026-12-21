import type { Env } from "../env";
import { json } from "./http";

type Handler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

const COOKIE = "ts_admin";
export const SESSION_DAYS = 30;

/** The addresses allowed into the admin screens, from the ADMIN_EMAILS secret. */
export function adminEmails(env: Env): string[] {
  return (env.ADMIN_EMAILS ?? "")
    .split(/[,;\s]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=") || null;
  }
  return null;
}

export function sessionToken(request: Request): string | null {
  return readCookie(request, COOKIE);
}

/** The cookie that keeps an admin signed in. Pass null to clear it. */
export function sessionCookie(token: string | null): string {
  const base = `${COOKIE}=${token ?? ""}; Path=/; HttpOnly; Secure; SameSite=Lax`;
  return token ? `${base}; Max-Age=${SESSION_DAYS * 24 * 60 * 60}` : `${base}; Max-Age=0`;
}

/** The signed-in admin's email, or null. Removing an address from ADMIN_EMAILS signs it out. */
export async function currentAdmin(request: Request, env: Env): Promise<string | null> {
  const token = sessionToken(request);
  if (!token) return null;
  const row = await env.DB.prepare("SELECT email FROM admin_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(await sha256(token), new Date().toISOString())
    .first<{ email: string }>();
  if (!row) return null;
  return adminEmails(env).includes(row.email) ? row.email : null;
}

/** True unless the browser says the request came from another site. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}

/** Wraps a function so only a signed-in admin, on this site, can call it. */
export function adminOnly(handler: Handler): Handler {
  return async (request, env, ctx) => {
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
    if (!(await currentAdmin(request, env))) return json({ error: "Admin sign-in required" }, 401);
    return handler(request, env, ctx);
  };
}
