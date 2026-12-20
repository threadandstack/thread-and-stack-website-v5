import Stripe from "stripe";
import type { Env } from "../env";

// "live" takes real payments; "sandbox" is Stripe's test mode. The browser says which one it is
// using (it follows the publishable key the site was built with), and the matching secret key is used.
export type StripeMode = "sandbox" | "live";

export function stripeFor(env: Env, mode: StripeMode): Stripe {
  const key = mode === "live" ? env.STRIPE_KEY : env.STRIPE_TEST_KEY;
  if (!key) throw new Error(`Stripe is not configured for ${mode} payments`);
  return new Stripe(key, { apiVersion: "2026-03-25.dahlia" as any, httpClient: Stripe.createFetchHttpClient() });
}

/** Checks a Stripe webhook's signature and returns the event. Throws if it is not genuine. */
export async function verifyWebhook(
  request: Request,
  env: Env,
  mode: StripeMode,
): Promise<{ type: string; data: { object: any } }> {
  const secret = mode === "live" ? env.STRIPE_WEBHOOK_SECRET : env.STRIPE_TEST_WEBHOOK_SECRET;
  if (!secret) throw new Error(`Webhook secret is not configured for ${mode}`);

  const signature = request.headers.get("stripe-signature");
  const body = await request.text();
  if (!signature || !body) throw new Error("Missing signature or body");

  let timestamp: string | undefined;
  const v1Signatures: string[] = [];
  for (const part of signature.split(",")) {
    const [key, value] = part.split("=", 2);
    if (key === "t") timestamp = value;
    if (key === "v1") v1Signatures.push(value);
  }
  if (!timestamp || v1Signatures.length === 0) throw new Error("Invalid signature format");
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) throw new Error("Webhook timestamp too old");

  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  const expected = [...new Uint8Array(signed)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!v1Signatures.includes(expected)) throw new Error("Invalid webhook signature");

  return JSON.parse(body);
}
