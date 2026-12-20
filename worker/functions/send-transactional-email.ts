import type { Env } from "../env";
import { sendTransactionalEmail } from "../lib/email";
import { json, readBody } from "../lib/http";

// The only templates a browser may ask for. Booking emails are sent by the booking code itself,
// never on a browser's say-so. Notification templates always go to their fixed recipient.
const BROWSER_TEMPLATES = new Set([
  "lead-visitor-confirmation",
  "lead-admin-notification",
  "unleash-resources-confirmation",
  "unleash-lead-admin-notification",
]);

export async function sendTransactionalEmailFunction(request: Request, env: Env): Promise<Response> {
  const body = await readBody<Record<string, any>>(request);
  const templateName = body.templateName || body.template_name;
  const recipientEmail = body.recipientEmail || body.recipient_email;
  const idempotencyKey = body.idempotencyKey || body.idempotency_key;
  const templateData = body.templateData && typeof body.templateData === "object" ? body.templateData : {};

  if (!templateName) return json({ error: "templateName is required" }, 400);
  if (!BROWSER_TEMPLATES.has(templateName)) return json({ error: `Template '${templateName}' not found` }, 404);

  const result = await sendTransactionalEmail(env, { templateName, recipientEmail, idempotencyKey, templateData });

  if (result.ok) return json({ success: true, queued: false, duplicate: result.status === "duplicate" });
  if (result.status === "suppressed") return json({ success: false, reason: "email_suppressed" });
  if (result.status === "rate_limited") return json({ success: false, reason: "rate_limited" }, 429);
  return json({ error: result.error ?? "Failed to send email" }, result.error?.includes("required") ? 400 : 500);
}
