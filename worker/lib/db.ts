// Small helpers for reading D1 rows in the shape the site already expects from Postgres.

/** Parses a JSON-text array column back into an array. */
export function parseArray(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[];
  if (typeof value !== "string" || value === "") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toBool(value: unknown): boolean {
  return value === 1 || value === true || value === "1";
}

/** Converts the listed columns of a row from D1 storage types back to arrays and booleans. */
export function hydrate<T extends Record<string, unknown>>(
  row: T,
  columns: { arrays?: string[]; booleans?: string[] },
): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of columns.arrays ?? []) if (key in out) out[key] = parseArray(out[key]);
  for (const key of columns.booleans ?? []) if (key in out) out[key] = toBool(out[key]);
  return out as T;
}
