import type { Env } from "../env";
import { submitThroughOutbox, type OutboxWriter } from "../lib/form-outbox";
import { errorMessage, json, readBody } from "../lib/http";
import { notionRequest, richText } from "../lib/notion";

// A holding list in Notion until newsletters move to Resend.
const NEWSLETTER_DATABASE_ID = "43c8863b87d48135b334e5b2d9e39318";

type Subscriber = { email: string; firstName?: string; source?: string; subscribedOn: string };

// Adds a subscriber to the Newsletter Subscribers database, unless that email is already there.
export const writeSubscriberToNotion: OutboxWriter = async (env, subscriber: Subscriber) => {
  const existing = await notionRequest<{ results: { id: string }[] }>(env, `/databases/${NEWSLETTER_DATABASE_ID}/query`, {
    method: "POST",
    body: { filter: { property: "Email", title: { equals: subscriber.email } }, page_size: 1 },
  });
  if (existing.results.length) return existing.results[0].id;

  const properties: Record<string, unknown> = {
    Email: { title: richText(subscriber.email) },
    Status: { select: { name: "Subscribed" } },
    "Subscribed On": { date: { start: subscriber.subscribedOn.slice(0, 10) } },
    Source: { rich_text: richText(subscriber.source || "website") },
  };
  if (subscriber.firstName) properties["First Name"] = { rich_text: richText(subscriber.firstName) };

  const page = await notionRequest<{ id: string }>(env, "/pages", {
    method: "POST",
    body: { parent: { database_id: NEWSLETTER_DATABASE_ID }, properties },
  });
  return page.id;
};

export async function subscribeNewsletter(request: Request, env: Env): Promise<Response> {
  try {
    const body = await readBody<{ email?: unknown; first_name?: unknown; source?: unknown }>(request);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      return json({ error: "Please provide a valid email address" }, 400);
    }

    const subscriber: Subscriber = {
      email,
      firstName: typeof body.first_name === "string" ? body.first_name.trim().slice(0, 100) || undefined : undefined,
      source: typeof body.source === "string" ? body.source.trim().slice(0, 200) || undefined : undefined,
      subscribedOn: new Date().toISOString(),
    };
    await submitThroughOutbox(env, "newsletter", subscriber, writeSubscriberToNotion);

    return json({ success: true, message: "Successfully subscribed to newsletter" });
  } catch (error) {
    console.error("Error in subscribe-newsletter:", error);
    return json({ error: "An unexpected error occurred", message: errorMessage(error) }, 500);
  }
}
