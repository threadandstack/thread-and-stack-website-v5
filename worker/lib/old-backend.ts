import type { Env } from "../env";
import { json } from "./http";

// TEMPORARY: hand a request to the old Lovable backend for the paths not yet rebuilt here
// (for example rendering a page live from Notion on a cache miss). Goes at cutover.
export async function forwardToOldBackend(env: Env, name: string, body: unknown): Promise<Response> {
  if (!env.LOVABLE_SUPABASE_URL || !env.LOVABLE_SUPABASE_PUBLISHABLE_KEY) {
    return json({ error: "Not available yet" }, 503);
  }
  const response = await fetch(`${env.LOVABLE_SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.LOVABLE_SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${env.LOVABLE_SUPABASE_PUBLISHABLE_KEY}`,
    },
    body: JSON.stringify(body ?? {}),
  });
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": response.headers.get("Content-Type") ?? "application/json" },
  });
}
