import type { Context } from 'hono';
import type { z } from 'zod';
import { apiError } from '../lib/errors';

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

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
      response: apiError(c, 422, 'validation_failed', 'Request failed validation', result.error.issues),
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
      response: apiError(c, 422, 'validation_failed', 'Query failed validation', result.error.issues),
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
