import type Stripe from "stripe";
import type { Env } from "../env";
import { isCoCreationBooking } from "./co-creation-plans";
import { sendTransactionalEmail } from "./email";
import { submitThroughOutbox, type OutboxWriter } from "./form-outbox";
import { notionRequest, richText } from "./notion";
import { stripeFor, type StripeMode } from "./stripe";

const BOOKINGS_DATABASE_ID = "43c8863b87d4816ca24fc47d195fb89c";

export type BookingRow = {
  id: string;
  mode: StripeMode;
  name: string;
  email: string;
  role_org: string | null;
  focus: string | null;
  source: string | null;
  variant: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  coupon_code: string | null;
  discount_amount: number | null;
  consent_given: number;
  stripe_session_id: string | null;
  status: string;
  amount_paid: number | null;
  created_at: string;
};

/** Saves a booking as pending before the visitor is sent to pay. Returns its id. */
export async function createPendingBooking(
  env: Env,
  booking: Partial<BookingRow> & { name: string; email: string; mode: StripeMode },
): Promise<string> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO bookings (id, mode, name, email, role_org, focus, source, variant, utm_source, utm_medium, utm_campaign, coupon_code, discount_amount, consent_given, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
  )
    .bind(
      id, booking.mode, booking.name, booking.email, booking.role_org ?? null, booking.focus ?? null,
      booking.source ?? null, booking.variant ?? null, booking.utm_source ?? null, booking.utm_medium ?? null,
      booking.utm_campaign ?? null, booking.coupon_code ?? null, booking.discount_amount ?? null,
      booking.consent_given ? 1 : 0,
    )
    .run();
  return id;
}

/** Finds an existing Stripe customer for the email, or creates one, and records the booking details on it. */
export async function upsertCustomer(stripe: Stripe, email: string, name: string, metadata: Record<string, string>): Promise<string> {
  const existing = await stripe.customers.list({ email, limit: 1 });
  if (existing.data.length) {
    const customer = existing.data[0];
    await stripe.customers.update(customer.id, { name, metadata: { ...(customer.metadata ?? {}), ...metadata } });
    return customer.id;
  }
  return (await stripe.customers.create({ email, name, metadata })).id;
}

/**
 * Brings a booking up to date with what Stripe says about its checkout session.
 * Called from the thank-you page and from Stripe's webhook; both may arrive, in either order.
 * The "just paid" work (emails, coupon use, Notion record) happens exactly once.
 */
export async function settleCheckoutSession(env: Env, mode: StripeMode, sessionId: string) {
  const stripe = stripeFor(env, mode);
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const status = session.payment_status === "paid" ? "paid" : (session.status ?? "pending");
  const amountPaid = typeof session.amount_total === "number" ? session.amount_total : null;
  const couponCode = (session.metadata?.coupon_code ?? "").toString();

  const booking = await env.DB.prepare("SELECT * FROM bookings WHERE stripe_session_id = ?").bind(sessionId).first<BookingRow>();

  let justPaid = false;
  if (booking) {
    if (status === "paid") {
      // Only the first caller to flip the status to paid does the follow-up work.
      const result = await env.DB.prepare(
        "UPDATE bookings SET status = 'paid', amount_paid = ?, paid_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status != 'paid'",
      )
        .bind(amountPaid, booking.id)
        .run();
      justPaid = result.meta.changes === 1;
    } else {
      await env.DB.prepare("UPDATE bookings SET status = ?, amount_paid = ? WHERE id = ? AND status != 'paid'")
        .bind(status, amountPaid, booking.id)
        .run();
    }
  }

  if (justPaid && booking) {
    const buyerEmail = booking.email || session.customer_details?.email || null;
    const appliedCoupon = booking.coupon_code || couponCode || undefined;
    const isCoDesign = isCoCreationBooking(booking.variant);
    const prefix = isCoDesign ? "cd" : "ph";

    const jobs: Promise<unknown>[] = [];
    if (couponCode) {
      jobs.push(
        env.DB.prepare("INSERT OR IGNORE INTO coupon_redemptions (id, code, stripe_session_id, email) VALUES (?, ?, ?, ?)")
          .bind(crypto.randomUUID(), couponCode, sessionId, session.customer_details?.email ?? null)
          .run(),
      );
    }
    if (buyerEmail) {
      jobs.push(
        sendTransactionalEmail(env, {
          templateName: isCoDesign ? "co-design-buyer-confirmation" : "power-hour-buyer-confirmation",
          recipientEmail: buyerEmail,
          idempotencyKey: `${prefix}-buyer-${sessionId}`,
          templateData: { name: booking.name || session.metadata?.name, amountPaid: amountPaid ?? undefined, couponCode: appliedCoupon, variant: booking.variant ?? undefined },
        }),
      );
    }
    jobs.push(
      sendTransactionalEmail(env, {
        templateName: isCoDesign ? "co-design-admin-notification" : "power-hour-admin-notification",
        idempotencyKey: `${prefix}-admin-${sessionId}`,
        templateData: {
          name: booking.name, email: buyerEmail, roleOrg: booking.role_org, focus: booking.focus,
          amountPaid: amountPaid ?? undefined, couponCode: appliedCoupon, variant: booking.variant ?? undefined,
          source: booking.source, utmSource: booking.utm_source, utmMedium: booking.utm_medium, utmCampaign: booking.utm_campaign,
          environment: mode, stripeSessionId: sessionId,
        },
      }),
    );
    // Test-mode bookings stay out of Notion; only real payments are recorded there.
    if (mode === "live") {
      jobs.push(submitThroughOutbox(env, "booking", { ...booking, status: "paid", amount_paid: amountPaid, stripe_session_id: sessionId }, writeBookingToNotion));
    }
    const results = await Promise.allSettled(jobs);
    results.forEach((r, i) => r.status === "rejected" && console.error(`Post-payment job ${i} failed`, r.reason));
  }

  return { session, status, amountPaid };
}

function offerName(booking: BookingRow): string {
  if (booking.variant === "co-creation-monthly") return "Co-Creation Sessions (Monthly)";
  if (booking.variant === "co-creation-upfront") return "Co-Creation Sessions (Upfront)";
  if (booking.variant === "co-design-six") return "Co-Design Series";
  if (booking.variant === "co-design-single") return "Co-Design Single Session";
  // A Diagnostic booked from the Co-Creation Sessions page is the first step of that engagement,
  // so it is labelled separately. The engagement itself is invoiced, never paid by card.
  if ((booking.source ?? "").startsWith("co-creation-sessions")) return "Stack Diagnostic (Co-Creation Sessions)";
  // The £395 hour is the Stack Diagnostic. "AI Power Hour" was its old name and only appears on past bookings.
  return "Stack Diagnostic";
}

// Writes one paid booking to the Bookings database in Notion.
export const writeBookingToNotion: OutboxWriter = async (env, booking: BookingRow) => {
  const utm = [booking.utm_source, booking.utm_medium, booking.utm_campaign].filter(Boolean).join(" / ");
  const properties: Record<string, unknown> = {
    Name: { title: richText(booking.name || "Anonymous") },
    Email: { email: booking.email },
    Offer: { select: { name: offerName(booking) } },
    "Payment Status": { select: { name: "Paid" } },
    "Booked On": { date: { start: (booking.created_at || new Date().toISOString()).slice(0, 10) } },
    "Consent Given": { checkbox: Boolean(booking.consent_given) },
    "Stripe Ref": { rich_text: richText(booking.stripe_session_id ?? "") },
  };
  if (typeof booking.amount_paid === "number") properties["Amount Paid"] = { number: booking.amount_paid / 100 };
  if (typeof booking.discount_amount === "number") properties["Discount"] = { number: booking.discount_amount / 100 };
  if (booking.role_org) properties["Role / Organisation"] = { rich_text: richText(booking.role_org) };
  if (booking.coupon_code) properties["Coupon Code"] = { rich_text: richText(booking.coupon_code) };
  if (booking.focus) properties["Focus"] = { rich_text: richText(booking.focus) };
  if (booking.source) properties["Source"] = { rich_text: richText(booking.source) };
  if (utm) properties["Campaign (UTM)"] = { rich_text: richText(utm) };

  const page = await notionRequest<{ id: string }>(env, "/pages", {
    method: "POST",
    body: { parent: { database_id: BOOKINGS_DATABASE_ID }, properties },
  });
  return page.id;
};
