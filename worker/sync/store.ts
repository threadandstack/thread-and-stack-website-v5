import type { Env } from "../env";

// The Notion sync code was written against Supabase. Rather than rewrite 2,000 lines of
// carefully tuned rendering, this gives it the same small set of calls it uses, backed by
// D1 (tables) and R2 (media). Only the operations the sync actually uses are implemented.

/** Media is stored as "__MEDIA__/<key>"; the API swaps in the real address when it answers. */
export const MEDIA_BASE = "__MEDIA__";

// Tables with no "id" column of their own.
const NO_ID = new Set(["sync_metadata"]);

type Result<T> = { data: T; error: { message: string } | null };

function toD1(value: unknown): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "object") return JSON.stringify(value);
  return value as string | number;
}

class Query implements PromiseLike<Result<any>> {
  private columns = "*";
  private conditions: { column: string; value: unknown }[] = [];
  private action: "select" | "delete" = "select";
  private inFilter: { column: string; values: unknown[] } | null = null;

  constructor(
    private db: D1Database,
    private table: string,
  ) {}

  select(columns = "*"): this {
    this.columns = columns;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.conditions.push({ column, value });
    return this;
  }

  delete(): this {
    this.action = "delete";
    return this;
  }

  in(column: string, values: unknown[]): this {
    this.inFilter = { column, values };
    return this;
  }

  async single(): Promise<Result<any>> {
    return this.maybeSingle();
  }

  async maybeSingle(): Promise<Result<any>> {
    try {
      const { where, binds } = this.where();
      const row = await this.db.prepare(`SELECT ${this.columns} FROM ${this.table}${where} LIMIT 1`).bind(...binds).first();
      return { data: row ?? null, error: null };
    } catch (error) {
      return { data: null, error: { message: error instanceof Error ? error.message : "Query failed" } };
    }
  }

  async upsert(row: Record<string, unknown>, options: { onConflict: string }): Promise<Result<null>> {
    try {
      const values: Record<string, unknown> = { ...row };
      if (!NO_ID.has(this.table) && values.id === undefined) values.id = crypto.randomUUID();
      const columns = Object.keys(values);
      // On a conflict keep the existing row's id and creation time, and update everything else.
      const updates = columns.filter((c) => c !== "id" && c !== options.onConflict).map((c) => `${c} = excluded.${c}`);
      const sql =
        `INSERT INTO ${this.table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")}) ` +
        `ON CONFLICT(${options.onConflict}) DO ${updates.length ? `UPDATE SET ${updates.join(", ")}` : "NOTHING"}`;
      await this.db.prepare(sql).bind(...columns.map((c) => toD1(values[c]))).run();
      return { data: null, error: null };
    } catch (error) {
      return { data: null, error: { message: error instanceof Error ? error.message : "Upsert failed" } };
    }
  }

  private where(): { where: string; binds: (string | number | null)[] } {
    const parts = this.conditions.map((c) => `${c.column} = ?`);
    const binds = this.conditions.map((c) => toD1(c.value));
    if (this.inFilter) {
      parts.push(`${this.inFilter.column} IN (SELECT value FROM json_each(?))`);
      binds.push(JSON.stringify(this.inFilter.values));
    }
    return { where: parts.length ? ` WHERE ${parts.join(" AND ")}` : "", binds };
  }

  // Awaiting the query itself runs it: a plain select returns every row, a delete removes the matches.
  then<A = Result<any>, B = never>(
    onFulfilled?: ((value: Result<any>) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(onFulfilled, onRejected);
  }

  private async run(): Promise<Result<any>> {
    try {
      const { where, binds } = this.where();
      if (this.action === "delete") {
        // Never delete a whole table by accident.
        if (!where) throw new Error("Refusing to delete without a filter");
        await this.db.prepare(`DELETE FROM ${this.table}${where}`).bind(...binds).run();
        return { data: null, error: null };
      }
      const { results } = await this.db.prepare(`SELECT ${this.columns} FROM ${this.table}${where}`).bind(...binds).all();
      return { data: results, error: null };
    } catch (error) {
      return { data: null, error: { message: error instanceof Error ? error.message : "Query failed" } };
    }
  }
}

export function createStore(env: Env) {
  return {
    from: (table: string) => new Query(env.DB, table),
    storage: {
      // One bucket only, so the bucket name the old code passes is ignored.
      from: (_bucket: string) => ({
        async list(folder: string, options?: { search?: string }): Promise<Result<{ name: string }[]>> {
          const prefix = `${folder}/${options?.search ?? ""}`;
          const listed = await env.MEDIA.list({ prefix, limit: 100 });
          return { data: listed.objects.map((o) => ({ name: o.key.slice(folder.length + 1) })), error: null };
        },
        async upload(path: string, data: ArrayBuffer, options?: { contentType?: string }): Promise<Result<null>> {
          try {
            await env.MEDIA.put(path, data, { httpMetadata: { contentType: options?.contentType || undefined } });
            return { data: null, error: null };
          } catch (error) {
            return { data: null, error: { message: error instanceof Error ? error.message : "Upload failed" } };
          }
        },
      }),
    },
  };
}
