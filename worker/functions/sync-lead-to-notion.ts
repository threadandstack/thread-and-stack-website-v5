import type { Env } from "../env";
import { submitThroughOutbox, type OutboxWriter } from "../lib/form-outbox";
import { errorMessage, json, readBody } from "../lib/http";
import { notionRequest, richText } from "../lib/notion";

const WEBSITE_LEADS_DATABASE_ID = "2bd8863b87d480669541f70cf640a28f";
const GA4_MEASUREMENT_ID = "G-HNPPG3WWLN";

type Lead = { name: string; email: string; message: string; source: string };

// Writes one lead to the Website Leads database in Notion.
export const writeLeadToNotion: OutboxWriter = async (env, lead: Lead) => {
  const page = await notionRequest<{ id: string }>(env, "/pages", {
    method: "POST",
    body: {
      parent: { database_id: WEBSITE_LEADS_DATABASE_ID },
      properties: {
        Name: { title: richText(lead.name || "Anonymous") },
        Email: { email: lead.email },
        Message: { rich_text: richText(lead.message || "") },
        Source: { rich_text: richText(lead.source || "website") },
      },
    },
  });
  return page.id;
};

// A lead from any of the site's forms. It is saved first, then written to Notion; if Notion
// is unavailable the write is retried on the schedule, so the lead is never dropped.
export async function syncLeadToNotion(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  try {
    const body = await readBody<{ name?: unknown; email?: unknown; message?: unknown; source?: unknown }>(request);
    const name = typeof body.name === "string" ? body.name : "";
    const message = typeof body.message === "string" ? body.message : "";
    const source = typeof body.source === "string" && body.source ? body.source : "website";
    const email = typeof body.email === "string" ? body.email.trim() : "";

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.toLowerCase()) || email.length > 255) return json({ error: "Invalid email" }, 400);
    if (name.length > 100) return json({ error: "Name too long" }, 400);
    if (message.length > 5000) return json({ error: "Message too long" }, 400);

    const lead: Lead = { name, email, message, source };
    const { notionPageId } = await submitThroughOutbox(env, "lead", lead, writeLeadToNotion);

    ctx.waitUntil(sendGA4Event(env, "contact_form_submit", { source, content_type: "lead" }));

    return json({ success: true, notionPageId, queued: notionPageId === null });
  } catch (error) {
    console.error("Error saving lead:", error);
    return json({ error: errorMessage(error) }, 500);
  }
}

async function sendGA4Event(env: Env, eventName: string, params: Record<string, string | number>): Promise<void> {
  if (!env.GA4_API_SECRET) return;
  try {
    await fetch(
      `https://www.google-analytics.com/mp/collect?measurement_id=${GA4_MEASUREMENT_ID}&api_secret=${env.GA4_API_SECRET}`,
      {
        method: "POST",
        body: JSON.stringify({
          client_id: crypto.randomUUID(),
          events: [{ name: eventName, params: { ...params, engagement_time_msec: 100, session_id: Date.now().toString() } }],
        }),
      },
    );
  } catch (error) {
    console.error("GA4 tracking error:", error);
  }
}
