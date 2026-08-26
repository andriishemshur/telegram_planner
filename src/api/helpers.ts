import type { Context } from 'hono';
import type { z } from 'zod';
import { apiError } from '../lib/errors';

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

/**
 * Turns Zod's issue list into one sentence a user can act on — "Title is
 * required" rather than a generic "Request failed validation" that forces the
 * client to guess. Field name is prefixed only when it isn't obvious from a
 * single-field form (path is empty when the schema itself is the field, e.g.
 * a bare `title` schema; non-empty when it's a named property of an object).
 */
function summarizeIssues(issues: z.core.$ZodIssue[]): string {
  const first = issues[0];
  if (!first) return 'Validation failed';
  const field = first.path.length > 0 ? String(first.path[first.path.length - 1]) : null;
  const label = field ? field.charAt(0).toUpperCase() + field.slice(1) : null;
  // Avoid a redundant "Title: Title is required" when the message already
  // names the field itself.
  if (label && !first.message.toLowerCase().startsWith(label.toLowerCase())) {
    return `${label}: ${first.message}`;
  }
  return first.message;
}

/** JSON body → Zod. Malformed JSON is 400; failed validation is 422. */
export async function parseBody<S extends z.ZodType>(
  c: Context,
  schema: S,
): Promise<Parsed<z.output<S>>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return { ok: false, response: apiError(c, 400, 'malformed_json', 'Body must be valid JSON') };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    return {
      ok: false,
      response: apiError(
        c,
        422,
        'validation_failed',
        summarizeIssues(result.error.issues),
        result.error.issues,
      ),
    };
  }
  return { ok: true, value: result.data };
}

export function parseQuery<S extends z.ZodType>(
  c: Context,
  schema: S,
): Parsed<z.output<S>> {
  const result = schema.safeParse(c.req.query());
  if (!result.success) {
    return {
      ok: false,
      response: apiError(
        c,
        422,
        'validation_failed',
        summarizeIssues(result.error.issues),
        result.error.issues,
      ),
    };
  }
  return { ok: true, value: result.data };
}

export const DEFAULT_LIMIT = 50;

export function nextCursorOf<T extends { id: string }>(
  items: T[],
  limit: number,
): string | null {
  return items.length === limit ? items[items.length - 1]!.id : null;
}
