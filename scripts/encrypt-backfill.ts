/**
 * One-time (but idempotent — safe to re-run) backfill that encrypts any
 * still-plaintext task/inbox/project content in a D1 database.
 *
 * Why this exists rather than a migration: encryption is applied by the
 * Worker on write, not by SQL. Rows written before encryption shipped are
 * decrypted transparently by the legacy-plaintext fallback in
 * src/lib/crypto.ts, but they stay plaintext on disk until something rewrites
 * them. This script does that rewrite directly, without needing to round-trip
 * every row through a real API request.
 *
 * Needed again if: data is ever restored from a pre-encryption backup, or a
 * future change adds a new field to the encrypted set.
 *
 * Usage:
 *   ENCRYPTION_KEY=$(cat ~/.config/telegram-planner/encryption_key_prod) \
 *     npx tsx scripts/encrypt-backfill.ts planner-db-eu
 *
 *   ENCRYPTION_KEY=$(cat ~/.config/telegram-planner/encryption_key_dev) \
 *     npx tsx scripts/encrypt-backfill.ts planner-db-dev --env dev
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const VERSION_PREFIX = 'v1:';
const IV_BYTES = 12;

const [, , dbName, ...rest] = process.argv;
const envFlag = rest.includes('--env') ? ['--env', rest[rest.indexOf('--env') + 1]!] : [];
const rawKey = process.env.ENCRYPTION_KEY;

if (!dbName || !rawKey) {
  console.error('Usage: ENCRYPTION_KEY=<base64> npx tsx scripts/encrypt-backfill.ts <db-name> [--env <env>]');
  process.exit(1);
}

async function importKey(base64Key: string): Promise<CryptoKey> {
  const raw = Buffer.from(base64Key, 'base64');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
}

async function encryptField(key: CryptoKey, plain: string): Promise<string> {
  const iv = randomBytes(IV_BYTES);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
  const combined = Buffer.concat([iv, Buffer.from(ciphertext)]);
  return VERSION_PREFIX + combined.toString('base64');
}

function d1Query<T>(sql: string): T[] {
  const out = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', dbName!, '--remote', ...envFlag, '--command', sql, '-y', '--json'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  const parsed = JSON.parse(out) as Array<{ results: T[] }>;
  return parsed[0]?.results ?? [];
}

function d1ApplyFile(path: string): void {
  execFileSync('npx', ['wrangler', 'd1', 'execute', dbName!, '--remote', ...envFlag, '--file', path, '-y'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: 'inherit',
  });
}

const isPlaintext = (v: string | null): v is string => v !== null && !v.startsWith(VERSION_PREFIX);

type Table = { name: string; textFields: string[] };
const TABLES: Table[] = [
  { name: 'tasks', textFields: ['title', 'notes'] },
  { name: 'inbox_items', textFields: ['title', 'body'] },
  { name: 'projects', textFields: ['title', 'goal', 'notes'] },
];

async function main(): Promise<void> {
  const key = await importKey(rawKey!);
  const statements: string[] = [];
  let totalRows = 0;
  let totalFields = 0;

  for (const table of TABLES) {
    const cols = ['id', ...table.textFields].join(', ');
    const rows = d1Query<Record<string, string | null>>(`select ${cols} from ${table.name}`);
    for (const row of rows) {
      const sets: string[] = [];
      for (const field of table.textFields) {
        const value = row[field] ?? null;
        if (!isPlaintext(value)) continue; // already encrypted, or genuinely NULL — skip
        const encrypted = await encryptField(key, value);
        // base64 (+ our literal 'v1:' prefix) never contains a single quote,
        // so no SQL escaping is needed for this specific value shape.
        sets.push(`${field} = '${encrypted}'`);
        totalFields++;
      }
      if (sets.length > 0) {
        statements.push(`UPDATE ${table.name} SET ${sets.join(', ')} WHERE id = '${row.id}';`);
        totalRows++;
      }
    }
  }

  if (statements.length === 0) {
    console.log('Nothing to do — every row is already encrypted.');
    return;
  }

  const tmpFile = `/tmp/encrypt-backfill-${dbName}-${Date.now()}.sql`;
  writeFileSync(tmpFile, statements.join('\n') + '\n');
  console.log(`Encrypting ${totalFields} fields across ${totalRows} rows in ${dbName}...`);
  d1ApplyFile(tmpFile);
  unlinkSync(tmpFile);
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
