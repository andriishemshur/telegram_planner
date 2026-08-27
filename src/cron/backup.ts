import type { Env } from '../index';

/**
 * Weekly off-site backup. Fires from the `0 4 * * 1` cron (Monday 04:00 UTC).
 *
 * A backup you have to remember to take is not a backup — the README told you
 * to run `d1 export` every week and nobody ever does. This runs it for you:
 * Cloudflare's D1 REST export API produces a SQL dump, and we copy that dump
 * into an R2 bucket keyed by date, pruning ones older than the retention
 * window.
 *
 * The dump contains task/inbox/project content as ciphertext (encryption is
 * applied on write — see src/lib/crypto.ts), so the backup is only useful
 * alongside ENCRYPTION_KEY. Both need the same backup discipline; this covers
 * the data half.
 *
 * Needs three things wired that the reminders cron doesn't:
 *   - R2 bucket bound as BACKUPS (wrangler.jsonc)
 *   - CF_API_TOKEN secret with D1:Edit on the account
 *   - CF_ACCOUNT_ID + D1_DATABASE_ID vars (already public in wrangler.jsonc)
 * If any is missing the run logs once and returns — a half-configured backup
 * should be loud in the logs, not a silent no-op that looks fine.
 */

const RETENTION_DAYS = 90;
const MIN_KEEP = 8; // never prune below this many, whatever their age
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 40; // ~80s ceiling on the export itself

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type ExportResult = {
  success: boolean;
  result?: {
    status?: 'processing' | 'complete';
    at_bookmark?: string;
    error?: string;
    result?: { filename?: string; signed_url?: string };
  };
  errors?: Array<{ message: string }>;
};

function log(level: 'info' | 'error', fields: Record<string, unknown>): void {
  console.log(JSON.stringify({ level, source: 'backup', ...fields }));
}

async function notifyOwner(env: Env, text: string): Promise<void> {
  if (!env.BOT_TOKEN || !env.OWNER_TELEGRAM_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.OWNER_TELEGRAM_ID, text }),
    });
  } catch {
    // best-effort; the log line is the real record
  }
}

/** Kick off the export and poll the same endpoint until it produces a signed URL. */
async function requestExport(env: Env): Promise<string> {
  const base = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${env.D1_DATABASE_ID}/export`;
  const headers = {
    Authorization: `Bearer ${env.CF_API_TOKEN}`,
    'Content-Type': 'application/json',
  };

  let body: Record<string, unknown> = {
    output_format: 'polling',
    dump_options: { no_schema: false, no_data: false },
  };

  for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt++) {
    const res = await fetch(base, { method: 'POST', headers, body: JSON.stringify(body) });
    const json = (await res.json()) as ExportResult;

    if (!res.ok || !json.success) {
      const msg = json.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`;
      throw new Error(`export API rejected the request: ${msg}`);
    }

    const r = json.result;
    if (r?.error) throw new Error(`export failed: ${r.error}`);
    if (r?.status === 'complete') {
      const url = r.result?.signed_url;
      if (!url) throw new Error('export reported complete but returned no signed_url');
      return url;
    }

    // still processing — poll with the bookmark it handed back
    if (r?.at_bookmark) body = { output_format: 'polling', current_bookmark: r.at_bookmark };
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(`export did not finish within ${(POLL_MAX_ATTEMPTS * POLL_INTERVAL_MS) / 1000}s`);
}

/**
 * The upload time in the key (`…/2026-08-27T0400Z.sql`), or null if the key
 * isn't one of ours. Parsing the key rather than trusting R2's `uploaded`
 * metadata means a re-copied object can't dodge retention.
 */
function backupDate(key: string): Date | null {
  const m = key.match(/(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})Z\.sql$/);
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Delete backups older than the retention window, keeping at least MIN_KEEP. */
async function prune(env: Env, prefix: string, now: Date): Promise<number> {
  const listed = await env.BACKUPS!.list({ prefix });
  const cutoff = now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000;

  const dated = listed.objects
    .map((o) => ({ key: o.key, at: backupDate(o.key) }))
    .filter((o): o is { key: string; at: Date } => o.at !== null)
    .sort((a, b) => b.at.getTime() - a.at.getTime()); // newest first

  // keep the MIN_KEEP most recent regardless of age, prune the rest if stale
  const stale = dated.slice(MIN_KEEP).filter((o) => o.at.getTime() < cutoff);

  for (const o of stale) await env.BACKUPS!.delete(o.key);
  return stale.length;
}

export async function runBackup(env: Env, now: Date = new Date()): Promise<void> {
  const missing = [
    !env.BACKUPS && 'BACKUPS binding',
    !env.CF_API_TOKEN && 'CF_API_TOKEN',
    !env.CF_ACCOUNT_ID && 'CF_ACCOUNT_ID',
    !env.D1_DATABASE_ID && 'D1_DATABASE_ID',
  ].filter(Boolean);
  if (missing.length > 0) {
    log('error', { message: `backup not configured, skipping: missing ${missing.join(', ')}` });
    return;
  }

  const stamp = now.toISOString().slice(0, 16).replace(/:/g, ''); // 2026-08-27T0400
  const key = `backups/${env.D1_DATABASE_ID}/${stamp}Z.sql`;

  try {
    const signedUrl = await requestExport(env);

    const dump = await fetch(signedUrl);
    if (!dump.ok || !dump.body) throw new Error(`downloading the dump failed: HTTP ${dump.status}`);

    await env.BACKUPS!.put(key, dump.body, {
      httpMetadata: { contentType: 'application/sql' },
    });

    const head = await env.BACKUPS!.head(key);
    const bytes = head?.size ?? 0;
    if (bytes === 0) throw new Error('stored object is empty');

    const pruned = await prune(env, `backups/${env.D1_DATABASE_ID}/`, now);
    log('info', { message: 'backup stored', key, bytes, pruned });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log('error', { message: `backup failed: ${message}`, key });
    await notifyOwner(env, `⚠️ Planner backup failed: ${message}`);
  }
}
