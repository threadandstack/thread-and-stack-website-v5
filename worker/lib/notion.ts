import type { Env } from "../env";

const NOTION_VERSION = "2022-06-28";

export class NotionError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Calls the Notion API, retrying briefly when Notion is rate-limiting or having a wobble. */
export async function notionRequest<T = any>(env: Env, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!env.NOTION_API_KEY) throw new NotionError("NOTION_API_KEY is not configured", 0);

  let lastError: NotionError | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(`https://api.notion.com/v1${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${env.NOTION_API_KEY}`,
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });

    if (response.ok) return (await response.json()) as T;

    const data = (await response.json().catch(() => ({}))) as { message?: string };
    lastError = new NotionError(`Notion API error: ${data.message || response.statusText}`, response.status);

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable) throw lastError;
    const retryAfter = Number(response.headers.get("Retry-After")) || 0;
    await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(retryAfter * 1000, 500 * (attempt + 1)), 3000)));
  }
  throw lastError ?? new NotionError("Notion API error", 0);
}

export const richText = (content: string) => [{ text: { content: content.slice(0, 2000) } }];
