import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: brokeredPreviewStorage(),
    persistSession: true,
    autoRefreshToken: true,
  }
});

// --- Move off Lovable -------------------------------------------------------
// Backend functions are being rebuilt on Cloudflare one at a time. Those listed here are
// served by the Cloudflare Worker at /api/fn/<name>; everything else still goes to the old
// backend. Call sites keep using supabase.functions.invoke() and get the same { data, error }.
const CLOUDFLARE_FUNCTIONS = new Set<string>([
  "admin-login",
  "admin-logout",
  "admin-page-seo",
  "admin-portfolio-access",
  "admin-session",
  "admin-verify",
  "geo-ai-test",
  "geo-scan-page",
  "get-analytics",
  "sync-blog-cache",
  "sync-portfolio-cache",
  "confirm-power-hour-checkout",
  "create-power-hour-checkout",
  "fetch-blog-post",
  "fetch-blog-posts",
  "fetch-builds",
  "fetch-events",
  "fetch-notion-page",
  "fetch-page-seo",
  "fetch-portfolio",
  "fetch-portfolio-page",
  "fiction-favorites",
  "handle-email-unsubscribe",
  "send-transactional-email",
  "subscribe-newsletter",
  "sync-lead-to-notion",
  "verify-portfolio-password",
]);

async function invokeCloudflare(name: string, options?: { body?: unknown; method?: string }) {
  try {
    const method = (options?.method ?? "POST").toUpperCase();
    const response = await fetch(`/api/fn/${name}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "GET" || method === "HEAD" ? undefined : JSON.stringify(options?.body ?? {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error((data && data.error) || `Request failed with status ${response.status}`);
      return { data: null, error: Object.assign(error, { context: response }) };
    }
    return { data, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error("Network error") };
  }
}

// supabase.functions is a getter that builds a new client on every access, so the routing has
// to wrap the getter itself; patching one client would be thrown away on the next call.
const functionsDescriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(supabase), "functions");

function withCloudflareRouting<T extends { invoke: (...args: any[]) => any }>(client: T): T {
  const invokeOldBackend = client.invoke.bind(client);
  client.invoke = (name: string, options?: any) =>
    // A name may carry a query string, as in "confirm-power-hour-checkout?sessionId=...".
    CLOUDFLARE_FUNCTIONS.has(name.split("?")[0]) ? invokeCloudflare(name, options) : invokeOldBackend(name, options);
  return client;
}

if (functionsDescriptor?.get) {
  const getFunctions = functionsDescriptor.get;
  Object.defineProperty(supabase, "functions", {
    configurable: true,
    get: () => withCloudflareRouting(getFunctions.call(supabase)),
  });
} else {
  withCloudflareRouting(supabase.functions);
}

