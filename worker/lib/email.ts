import * as React from "react";
import { renderAsync } from "@react-email/components";
import { TEMPLATES } from "../emails/registry";
import type { Env } from "../env";
import { errorMessage } from "./http";

const FROM = "Brendan at Thread & Stack <noreply@threadandstack.com>";
const REPLY_TO = "br@brendanrodgers.uk";
// A visitor-facing address gets at most this many emails a day, whoever asks for them.
const DAILY_LIMIT_PER_RECIPIENT = 5;

export type SendResult =
  | { ok: true; status: "sent" | "duplicate" }
  | { ok: false; status: "suppressed" | "rate_limited" | "failed" | "not_configured"; error?: string };

/**
 * Sends one templated email through Resend.
 * Order matters: never send to a suppressed address, never send the same message twice,
 * and never let one address be flooded.
 */
export async function sendTransactionalEmail(
  env: Env,
  input: {
    templateName: string;
    recipientEmail?: string;
    idempotencyKey?: string;
    templateData?: Record<string, any>;
    /** Skip the per-address daily cap. Only for mail the recipient asked for themselves, such as a sign-in link. */
    skipDailyLimit?: boolean;
  },
): Promise<SendResult> {
  const template = TEMPLATES[input.templateName];
  if (!template) return { ok: false, status: "failed", error: `Template '${input.templateName}' not found` };

  // Notification templates carry a fixed recipient, which always wins over what the caller sent.
  const recipient = (template.to || input.recipientEmail || "").trim().toLowerCase();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return { ok: false, status: "failed", error: "recipientEmail is required" };
  }
  const messageId = input.idempotencyKey || crypto.randomUUID();
  const log = (status: string, error?: string, providerId?: string) =>
    env.DB.prepare(
      "INSERT INTO email_send_log (id, message_id, template_name, recipient_email, status, error_message, provider_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(crypto.randomUUID(), messageId, input.templateName, recipient, status, error ?? null, providerId ?? null)
      .run();

  const suppressed = await env.DB.prepare("SELECT 1 FROM suppressed_emails WHERE email = ?").bind(recipient).first();
  if (suppressed) {
    await log("suppressed");
    return { ok: false, status: "suppressed" };
  }

  const already = await env.DB.prepare("SELECT 1 FROM email_send_log WHERE message_id = ? AND status = 'sent' LIMIT 1")
    .bind(messageId)
    .first();
  if (already) return { ok: true, status: "duplicate" };

  if (!template.to && !input.skipDailyLimit) {
    const recent = await env.DB.prepare(
      "SELECT count(*) AS n FROM email_send_log WHERE recipient_email = ? AND status = 'sent' AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')",
    )
      .bind(recipient)
      .first<{ n: number }>();
    if ((recent?.n ?? 0) >= DAILY_LIMIT_PER_RECIPIENT) {
      await log("rate_limited");
      return { ok: false, status: "rate_limited" };
    }
  }

  if (!env.RESEND_KEY) {
    await log("failed", "RESEND_KEY is not configured");
    return { ok: false, status: "not_configured" };
  }

  try {
    const token = await unsubscribeTokenFor(env, recipient);
    const data = input.templateData ?? {};
    const element = React.createElement(template.component, data);
    const html = await renderAsync(element);
    const text = await renderAsync(element, { plainText: true });
    const subject = typeof template.subject === "function" ? template.subject(data) : template.subject;
    const siteUrl = (env.SITE_URL || "https://threadandstack.com").replace(/\/$/, "");

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_KEY}`,
        "Content-Type": "application/json",
        // Resend refuses to send the same key twice within a day: a second guard against duplicates.
        "Idempotency-Key": messageId.slice(0, 256),
      },
      body: JSON.stringify({
        from: FROM,
        to: [recipient],
        reply_to: REPLY_TO,
        subject,
        html,
        text,
        headers: {
          // Lets mail apps show a one-click unsubscribe button.
          "List-Unsubscribe": `<${siteUrl}/api/fn/handle-email-unsubscribe?token=${token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: [{ name: "template", value: input.templateName.replace(/[^a-zA-Z0-9_-]/g, "_") }],
      }),
    });
    const result = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!response.ok) {
      const message = `Resend ${response.status}: ${result.message ?? "send failed"}`;
      await log("failed", message.slice(0, 500));
      return { ok: false, status: "failed", error: message };
    }
    await log("sent", undefined, result.id);
    return { ok: true, status: "sent" };
  } catch (error) {
    await log("failed", errorMessage(error).slice(0, 500));
    return { ok: false, status: "failed", error: errorMessage(error) };
  }
}

/** Each address has one unsubscribe token for life. */
async function unsubscribeTokenFor(env: Env, email: string): Promise<string> {
  const existing = await env.DB.prepare("SELECT token FROM email_unsubscribe_tokens WHERE email = ?")
    .bind(email)
    .first<{ token: string }>();
  if (existing) return existing.token;

  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare("INSERT OR IGNORE INTO email_unsubscribe_tokens (token, email) VALUES (?, ?)").bind(token, email).run();
  const stored = await env.DB.prepare("SELECT token FROM email_unsubscribe_tokens WHERE email = ?")
    .bind(email)
    .first<{ token: string }>();
  return stored?.token ?? token;
}
