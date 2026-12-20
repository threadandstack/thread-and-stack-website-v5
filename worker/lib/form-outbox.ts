import type { Env } from "../env";
import { errorMessage } from "./http";

// Each kind of form knows how to write itself to Notion and returns the new page id.
export type OutboxWriter = (env: Env, payload: any) => Promise<string>;

// After this many tries a submission is retried hourly instead of every run. It is never dropped.
const FREQUENT_ATTEMPTS = 20;

/** Saves a submission, then tries to write it to Notion straight away. Never loses the submission. */
export async function submitThroughOutbox(
  env: Env,
  kind: string,
  payload: unknown,
  write: OutboxWriter,
): Promise<{ id: string; notionPageId: string | null }> {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO form_submissions (id, kind, payload) VALUES (?, ?, ?)")
    .bind(id, kind, JSON.stringify(payload))
    .run();
  const notionPageId = await attempt(env, id, payload, write);
  return { id, notionPageId };
}

/** Retries anything still waiting. Called on the schedule. */
export async function retryPendingSubmissions(env: Env, writers: Record<string, OutboxWriter>): Promise<Record<string, number>> {
  const hourly = new Date().getUTCMinutes() < 5;
  const { results } = await env.DB.prepare(
    "SELECT id, kind, payload FROM form_submissions WHERE status = 'pending' AND (attempts < ? OR ? = 1) ORDER BY created_at LIMIT 25",
  )
    .bind(FREQUENT_ATTEMPTS, hourly ? 1 : 0)
    .all<{ id: string; kind: string; payload: string }>();

  let synced = 0;
  for (const row of results) {
    const write = writers[row.kind];
    if (!write) continue;
    if (await attempt(env, row.id, JSON.parse(row.payload), write)) synced++;
  }

  // Notion holds the record once synced; keep the copy here for 30 days as a safety net, then drop it.
  await env.DB.prepare(
    "DELETE FROM form_submissions WHERE status = 'synced' AND synced_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')",
  ).run();

  return { waiting: results.length, synced };
}

async function attempt(env: Env, id: string, payload: unknown, write: OutboxWriter): Promise<string | null> {
  try {
    const notionPageId = await write(env, payload);
    await env.DB.prepare(
      "UPDATE form_submissions SET status = 'synced', notion_page_id = ?, attempts = attempts + 1, last_error = NULL, synced_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
    )
      .bind(notionPageId, id)
      .run();
    return notionPageId;
  } catch (error) {
    console.error(`Form submission ${id} not written to Notion yet:`, error);
    await env.DB.prepare("UPDATE form_submissions SET attempts = attempts + 1, last_error = ? WHERE id = ?")
      .bind(errorMessage(error).slice(0, 500), id)
      .run();
    return null;
  }
}
