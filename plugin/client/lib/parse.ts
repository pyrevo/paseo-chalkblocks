import type { ZodType } from "zod";

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function parseJsonBlock<T>(raw: string, schema: ZodType<T>): ParseResult<T> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      ok: false,
      error: `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const path = firstIssue && firstIssue.path.length > 0 ? firstIssue.path.join(".") : "root";
    const message = firstIssue ? firstIssue.message : "Schema validation failed.";
    return {
      ok: false,
      error: `Invalid block (${path}): ${message}`,
    };
  }

  return { ok: true, value: result.data };
}
