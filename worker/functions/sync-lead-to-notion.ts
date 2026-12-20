import type { Env } from "../env";
import { submitThroughOutbox, type OutboxWriter } from "../lib/form-outbox";
import { errorMessage, json, readBody } from "../lib/http";
import { NotionError, notionRequest, richText } from "../lib/notion";

const WEBSITE_LEADS_DATABASE_ID = "2bd8863b87d480669541f70cf640a28f";
const GA4_MEASUREMENT_ID = "G-HNPPG3WWLN";
const OPT_INS = ["Notion Community", "Future Templates"];

type Lead = {
  name: string;
  email: string;
  message: string;
  source: string;
  role?: string;
  websiteUrl?: string;
  employeeRange?: string;
  optIns?: string[];
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  consent?: boolean;
  details?: string;
};

// Writes one lead to the Website Leads database in Notion. Optional fields are only set when present.
// If Notion rejects the full set (for example a property was renamed or removed), the lead is
// still written with the four core fields and everything else folded into the message.
export const writeLeadToNotion: OutboxWriter = async (env, lead: Lead) => {
  const core: Record<string, unknown> = {
    Name: { title: richText(lead.name || "Anonymous") },
    Email: { email: lead.email },
    Message: { rich_text: richText(lead.message || "") },
    Source: { rich_text: richText(lead.source || "website") },
  };
  const optional: Record<string, unknown> = { Status: { status: { name: "Lead" } } };
  if (lead.role) optional["Role"] = { rich_text: richText(lead.role) };
  if (lead.websiteUrl) optional["Website URL"] = { url: lead.websiteUrl };
  if (lead.employeeRange) optional["Employee Range"] = { rich_text: richText(lead.employeeRange) };
  if (lead.optIns?.length) optional["Opt-in Type"] = { multi_select: lead.optIns.map((name) => ({ name })) };
  if (lead.utmSource) optional["UTM Source"] = { rich_text: richText(lead.utmSource) };
  if (lead.utmMedium) optional["UTM Medium"] = { rich_text: richText(lead.utmMedium) };
  if (lead.utmCampaign) optional["UTM Campaign"] = { rich_text: richText(lead.utmCampaign) };
  if (typeof lead.consent === "boolean") optional["Consent Given"] = { checkbox: lead.consent };
  if (lead.details) optional["Form Details"] = { rich_text: richText(lead.details) };

  const create = (properties: Record<string, unknown>) =>
    notionRequest<{ id: string }>(env, "/pages", {
      method: "POST",
      body: { parent: { database_id: WEBSITE_LEADS_DATABASE_ID }, properties },
    });

  try {
    return (await create({ ...core, ...optional })).id;
  } catch (error) {
    if (!(error instanceof NotionError) || error.status !== 400) throw error;
    console.error("Notion rejected the full lead; writing core fields only:", error.message);
    const extras = [
      lead.role && `Role: ${lead.role}`,
      lead.websiteUrl && `Website: ${lead.websiteUrl}`,
      lead.employeeRange && `Employees: ${lead.employeeRange}`,
      lead.optIns?.length && `Opt-ins: ${lead.optIns.join(", ")}`,
      lead.utmSource && `UTM source: ${lead.utmSource}`,
      lead.utmMedium && `UTM medium: ${lead.utmMedium}`,
      lead.utmCampaign && `UTM campaign: ${lead.utmCampaign}`,
      typeof lead.consent === "boolean" && `Consent given: ${lead.consent ? "yes" : "no"}`,
      lead.details,
    ].filter(Boolean);
    const message = [lead.message, ...extras].filter(Boolean).join("\n");
    return (await create({ ...core, Message: { rich_text: richText(message) } })).id;
  }
};

const text = (value: unknown, max = 500): string => (typeof value === "string" ? value.trim().slice(0, max) : "");

// Labels for the keys forms send in `extra`, so Form Details reads as plain sentences.
const EXTRA_LABELS: Record<string, string> = {
  companyName: "Company",
  annualRevenue: "Annual revenue",
  firstName: "First name",
  lastName: "Last name",
  type: "Form",
};

// A lead from any of the site's forms. It is saved first, then written to Notion; if Notion
// is unavailable the write is retried on the schedule, so the lead is never dropped.
export async function syncLeadToNotion(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  try {
    const body = await readBody<Record<string, unknown>>(request);
    const name = typeof body.name === "string" ? body.name : "";
    const message = typeof body.message === "string" ? body.message : "";
    const source = text(body.source, 200) || "website";
    const email = typeof body.email === "string" ? body.email.trim() : "";

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.toLowerCase()) || email.length > 255) return json({ error: "Invalid email" }, 400);
    if (name.length > 100) return json({ error: "Name too long" }, 400);
    if (message.length > 5000) return json({ error: "Message too long" }, 400);

    // `extra` is a free-form object some forms send. Known keys get their own property;
    // the rest are listed in Form Details.
    const extra = body.extra && typeof body.extra === "object" ? (body.extra as Record<string, unknown>) : {};
    const detailLines = [text(body.details, 1500)];
    for (const [key, value] of Object.entries(extra)) {
      if (["jobRole", "companyWebsite", "employees"].includes(key)) continue;
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") continue;
      if (value === "") continue;
      detailLines.push(`${EXTRA_LABELS[key] ?? key}: ${String(value).slice(0, 300)}`);
    }

    const website = text(body.websiteUrl) || text(extra.companyWebsite);
    const websiteUrl = /^https?:\/\/\S+\.\S+/.test(website) ? website : /^[\w-]+(\.[\w-]+)+\S*$/.test(website) ? `https://${website}` : "";

    const lead: Lead = {
      name,
      email,
      message,
      source,
      role: text(body.role) || text(extra.jobRole) || undefined,
      websiteUrl: websiteUrl || undefined,
      employeeRange: text(body.employeeRange, 100) || text(extra.employees, 100) || undefined,
      optIns: Array.isArray(body.optIns) ? body.optIns.filter((o): o is string => OPT_INS.includes(o as string)) : undefined,
      utmSource: text(body.utmSource, 200) || undefined,
      utmMedium: text(body.utmMedium, 200) || undefined,
      utmCampaign: text(body.utmCampaign, 200) || undefined,
      consent: typeof body.consent === "boolean" ? body.consent : undefined,
      details: detailLines.filter(Boolean).join("\n").slice(0, 2000) || undefined,
    };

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
