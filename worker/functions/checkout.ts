import { z } from "zod";
import type { Env } from "../env";
import { createPendingBooking, settleCheckoutSession, upsertCustomer } from "../lib/bookings";
import { CO_CREATION_PLANS } from "../lib/co-creation-plans";
import { errorMessage, json } from "../lib/http";
import { stripeFor, verifyWebhook, type StripeMode } from "../lib/stripe";

// ----- Coupons ---------------------------------------------------------------------------

type CouponConfig =
  | { kind: "amount"; amountOff: number; maxUses: number; stripeId: string; name: string }
  | { kind: "percent"; percentOff: number; maxUses: number; stripeId: string; name: string };

const COUPONS: Record<string, CouponConfig> = {
  CHARITYMEETUP100: { kind: "amount", amountOff: 10000, maxUses: 10, stripeId: "charitymeetup100_v2", name: "Charity Meetup — £100 off" },
  IMPACT15: { kind: "percent", percentOff: 15, maxUses: 100, stripeId: "impact15_v1", name: "Impact teams — 15% off" },
};

const POWER_HOUR_PRICE_LOOKUP_KEY = "ai_power_hour_395_gbp";
const POWER_HOUR_PRICE_PENCE = 39500;

// ----- Shared input ----------------------------------------------------------------------

const baseFields = {
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(255),
  roleOrg: z.string().trim().max(255).optional().default(""),
  focus: z.string().trim().max(2000).optional().default(""),
  consent: z.boolean(),
  utmSource: z.string().trim().max(120).optional().default(""),
  utmMedium: z.string().trim().max(120).optional().default(""),
  utmCampaign: z.string().trim().max(120).optional().default(""),
  returnUrl: z.string().url(),
  environment: z.enum(["sandbox", "live"]),
  honeypot: z.string().optional().default(""),
};

/** After paying, Stripe may only send the visitor back to the site the request came from. */
function returnUrlAllowed(request: Request, returnUrl: string, path?: string): boolean {
  const target = new URL(returnUrl);
  const here = new URL(request.url);
  if (target.origin !== here.origin) return false;
  return path ? target.pathname === path : true;
}

async function parseBody<T extends z.ZodTypeAny>(request: Request, schema: T): Promise<{ data: z.infer<T> } | { response: Response }> {
  if (request.method !== "POST") return { response: json({ error: "Method not allowed" }, 405) };
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return { response: json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors }, 400) };
  return { data: parsed.data };
}

// ----- AI Power Hour / Stack Diagnostic --------------------------------------------------

const PowerHourSchema = z.object({
  ...baseFields,
  couponCode: z.string().trim().max(40).optional().default(""),
  source: z.string().trim().max(120).optional().default("charity-meetup-april26"),
});

export async function createPowerHourCheckout(request: Request, env: Env): Promise<Response> {
  try {
    const parsed = await parseBody(request, PowerHourSchema);
    if ("response" in parsed) return parsed.response;
    const data = parsed.data;
    if (data.honeypot) return json({ ok: true });
    if (!data.consent) return json({ error: "Consent is required" }, 400);
    if (!returnUrlAllowed(request, data.returnUrl)) return json({ error: "Invalid return URL" }, 400);

    const mode: StripeMode = data.environment;

    let coupon: CouponConfig | null = null;
    let couponCode = "";
    if (data.couponCode) {
      couponCode = data.couponCode.trim().toUpperCase();
      coupon = COUPONS[couponCode] ?? null;
      if (!coupon) return json({ error: "That coupon code is not valid." }, 400);
      const used = await env.DB.prepare("SELECT count(*) AS n FROM coupon_redemptions WHERE code = ?").bind(couponCode).first<{ n: number }>();
      if ((used?.n ?? 0) >= coupon.maxUses) {
        return json({ error: `Sorry — this coupon has reached its limit of ${coupon.maxUses} uses.` }, 400);
      }
    }

    const stripe = stripeFor(env, mode);
    const prices = await stripe.prices.list({ lookup_keys: [POWER_HOUR_PRICE_LOOKUP_KEY], limit: 1 });
    if (!prices.data.length) throw new Error("Price not found");
    const price = prices.data[0];

    let discounts: { coupon: string }[] | undefined;
    if (coupon) {
      const couponId = `${coupon.stripeId}_${mode}`;
      try {
        await stripe.coupons.retrieve(couponId);
      } catch {
        try {
          await stripe.coupons.create({
            id: couponId,
            ...(coupon.kind === "amount" ? { amount_off: coupon.amountOff, currency: "gbp" } : { percent_off: coupon.percentOff }),
            duration: "once",
            max_redemptions: coupon.maxUses,
            name: coupon.name,
          });
        } catch (createError) {
          console.error("Coupon create failed", createError);
          return json({ error: `Sorry — this coupon has reached its limit of ${coupon.maxUses} uses.` }, 400);
        }
      }
      discounts = [{ coupon: couponId }];
    }
    const discountPence = coupon
      ? coupon.kind === "amount" ? coupon.amountOff : Math.round((POWER_HOUR_PRICE_PENCE * coupon.percentOff) / 100)
      : null;

    const bookingId = await createPendingBooking(env, {
      mode, name: data.name, email: data.email, role_org: data.roleOrg || null, focus: data.focus || null, source: data.source,
      utm_source: data.utmSource || null, utm_medium: data.utmMedium || null, utm_campaign: data.utmCampaign || null,
      coupon_code: coupon ? couponCode : null, discount_amount: discountPence, consent_given: data.consent ? 1 : 0,
    });

    const customerMetadata: Record<string, string> = { booking_id: bookingId, source: data.source };
    if (data.roleOrg) customerMetadata.role_org = data.roleOrg;
    if (data.utmSource) customerMetadata.utm_source = data.utmSource;
    if (data.utmMedium) customerMetadata.utm_medium = data.utmMedium;
    if (data.utmCampaign) customerMetadata.utm_campaign = data.utmCampaign;
    if (coupon) customerMetadata.coupon_code = couponCode;
    const customerId = await upsertCustomer(stripe, data.email, data.name, customerMetadata);

    const productId = typeof price.product === "string" ? price.product : price.product.id;
    const description = (await stripe.products.retrieve(productId)).name;
    const shared = { booking_id: bookingId, coupon_code: coupon ? couponCode : "", source: data.source };

    const session = await stripe.checkout.sessions.create({
      line_items: [{ price: price.id, quantity: 1 }],
      mode: "payment",
      ui_mode: "embedded_page",
      return_url: data.returnUrl,
      customer: customerId,
      customer_update: { name: "auto", address: "auto" },
      invoice_creation: { enabled: true, invoice_data: { description, metadata: shared } },
      ...(discounts ? { discounts } : { allow_promotion_codes: false }),
      metadata: { ...shared, name: data.name, role_org: data.roleOrg || "", utm_source: data.utmSource || "", utm_medium: data.utmMedium || "", utm_campaign: data.utmCampaign || "" },
      payment_intent_data: { description, metadata: { ...shared, name: data.name, role_org: data.roleOrg || "" } },
    } as any);

    await env.DB.prepare("UPDATE bookings SET stripe_session_id = ? WHERE id = ?").bind(session.id, bookingId).run();
    return json({ clientSecret: session.client_secret });
  } catch (error) {
    console.error("create-power-hour-checkout error", error);
    return json({ error: errorMessage(error) }, 500);
  }
}

// ----- Co-Creation Sessions --------------------------------------------------------------

const CoDesignSchema = z.object({
  ...baseFields,
  variant: z.enum(["monthly", "upfront"]),
  source: z.string().trim().max(120).optional().default("co-creation-sessions"),
});

export async function createCoDesignCheckout(request: Request, env: Env): Promise<Response> {
  try {
    const parsed = await parseBody(request, CoDesignSchema);
    if ("response" in parsed) return parsed.response;
    const data = parsed.data;
    if (data.honeypot) return json({ ok: true });
    if (!data.consent) return json({ error: "Consent is required" }, 400);
    if (!returnUrlAllowed(request, data.returnUrl, "/co-design/thank-you")) return json({ error: "Invalid return URL" }, 400);

    const mode: StripeMode = data.environment;
    const stripe = stripeFor(env, mode);
    const plan = CO_CREATION_PLANS[data.variant];
    const isMonthly = data.variant === "monthly";

    const prices = await stripe.prices.list({ lookup_keys: [plan.lookupKey], limit: 1 });
    if (!prices.data.length) throw new Error(`Price not found for ${plan.lookupKey}`);
    const price = prices.data[0];
    const priceMatchesPlan =
      price.unit_amount === plan.price &&
      price.currency === "gbp" &&
      (isMonthly ? price.recurring?.interval === "month" && price.recurring?.interval_count === 1 : price.type === "one_time");
    if (!priceMatchesPlan) throw new Error("The configured price does not match this plan");

    const bookingId = await createPendingBooking(env, {
      mode, name: data.name, email: data.email, role_org: data.roleOrg || null, focus: data.focus || null, source: data.source,
      variant: plan.storedVariant, utm_source: data.utmSource || null, utm_medium: data.utmMedium || null,
      utm_campaign: data.utmCampaign || null, consent_given: data.consent ? 1 : 0,
    });

    const customerMetadata: Record<string, string> = { booking_id: bookingId, source: data.source, variant: plan.storedVariant };
    if (data.roleOrg) customerMetadata.role_org = data.roleOrg;
    if (data.utmSource) customerMetadata.utm_source = data.utmSource;
    if (data.utmMedium) customerMetadata.utm_medium = data.utmMedium;
    if (data.utmCampaign) customerMetadata.utm_campaign = data.utmCampaign;
    const customerId = await upsertCustomer(stripe, data.email, data.name, customerMetadata);

    const productId = typeof price.product === "string" ? price.product : price.product.id;
    const description = (await stripe.products.retrieve(productId)).name;
    const shared = { booking_id: bookingId, source: data.source, variant: plan.storedVariant };

    const session = await stripe.checkout.sessions.create({
      line_items: [{ price: price.id, quantity: 1 }],
      mode: isMonthly ? "subscription" : "payment",
      ui_mode: "embedded_page",
      return_url: data.returnUrl,
      customer: customerId,
      customer_update: { name: "auto", address: "auto" },
      ...(!isMonthly && { invoice_creation: { enabled: true, invoice_data: { description, metadata: shared } } }),
      allow_promotion_codes: false,
      metadata: { ...shared, name: data.name, role_org: data.roleOrg || "", utm_source: data.utmSource || "", utm_medium: data.utmMedium || "", utm_campaign: data.utmCampaign || "" },
      ...(isMonthly
        ? { subscription_data: { metadata: { ...customerMetadata, minimum_commitment_months: String(plan.minimumMonths) } } }
        : { payment_intent_data: { description, metadata: { ...shared, name: data.name, role_org: data.roleOrg || "" } } }),
    } as any);

    await env.DB.prepare("UPDATE bookings SET stripe_session_id = ? WHERE id = ?").bind(session.id, bookingId).run();
    return json({ clientSecret: session.client_secret });
  } catch (error) {
    console.error("create-co-design-checkout error", error);
    return json({ error: errorMessage(error) }, 500);
  }
}

// ----- Confirmation (called by the thank-you pages) --------------------------------------

const ConfirmSchema = z.object({ sessionId: z.string().min(1).max(255), environment: z.enum(["sandbox", "live"]) });

async function confirm(request: Request, env: Env, withVariant: boolean): Promise<Response> {
  try {
    const url = new URL(request.url);
    const parsed = ConfirmSchema.safeParse({ sessionId: url.searchParams.get("sessionId") ?? "", environment: url.searchParams.get("environment") ?? "" });
    if (!parsed.success) return json({ error: "Invalid input" }, 400);

    const { session, status, amountPaid } = await settleCheckoutSession(env, parsed.data.environment, parsed.data.sessionId);
    const result: Record<string, unknown> = {
      status,
      amountPaid,
      customerEmail: session.customer_details?.email ?? null,
      name: session.metadata?.name ?? null,
    };
    if (withVariant) result.variant = session.metadata?.variant ?? null;
    return json(result);
  } catch (error) {
    console.error("confirm checkout error", error);
    return json({ error: "Failed to confirm" }, 500);
  }
}

export const confirmPowerHourCheckout = (request: Request, env: Env) => confirm(request, env, false);
export const confirmCoDesignCheckout = (request: Request, env: Env) => confirm(request, env, true);

// ----- Stripe webhook --------------------------------------------------------------------

// Stripe calls this itself when a payment completes, so a booking is settled even if the
// visitor closes the tab before reaching the thank-you page.
export async function paymentsWebhook(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const mode = new URL(request.url).searchParams.get("env");
  if (mode !== "sandbox" && mode !== "live") return json({ received: true, ignored: "invalid env" });

  try {
    const event = await verifyWebhook(request, env, mode);
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      await settleCheckoutSession(env, mode, event.data.object.id);
    }
    return json({ received: true });
  } catch (error) {
    console.error("Webhook error:", error);
    return new Response("Webhook error", { status: 400 });
  }
}
