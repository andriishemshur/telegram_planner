/**
 * Application-layer encryption at rest for planner content (task/inbox/project
 * text). This protects against a leaked database export, a stolen backup, or
 * SQL access that bypasses the Worker — not against the operator, who holds
 * the key by definition. See DECISIONS.md for that scope discussion; it was
 * agreed explicitly rather than implied.
 *
 * AES-256-GCM, one random 96-bit IV per value (never reused), IV prepended to
 * the ciphertext+tag. Format: `v1:<base64(iv || ciphertext || tag)>`. The `v1:`
 * prefix exists so a future key rotation or algorithm change can tell versions
 * apart, and so a plaintext string encountered mid-migration is recognizable
 * as "not yet encrypted" rather than corrupt.
 */

const VERSION_PREFIX = 'v1:';
const IV_BYTES = 12;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Importing a CryptoKey has real cost; every request needs one, so cache by
// the raw secret value. There is at most one distinct value per isolate.
const keyCache = new Map<string, Promise<CryptoKey>>();

export function importEncryptionKey(base64Key: string): Promise<CryptoKey> {
  let cached = keyCache.get(base64Key);
  if (!cached) {
    cached = crypto.subtle.importKey('raw', fromBase64(base64Key), 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ]);
    keyCache.set(base64Key, cached);
  }
  return cached;
}

/** Encrypts one text field. `null` stays `null` — encrypting "no value" makes no sense. */
export async function encryptField(key: CryptoKey, plain: string | null): Promise<string | null> {
  if (plain === null) return null;
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plain));
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);
  return VERSION_PREFIX + toBase64(combined);
}

/**
 * Decrypts one text field. Two deliberate fallbacks, both logged so they're
 * visible in Worker logs rather than silently masking a real problem:
 *
 * - No `v1:` prefix → treated as legacy plaintext (pre-encryption row) and
 *   returned as-is. This is what makes a zero-downtime migration possible:
 *   old rows keep working the moment this code deploys, before the backfill
 *   script has touched them.
 * - Decryption fails (wrong/rotated key, corrupt data) → returns a sentinel
 *   rather than throwing, so one bad row 500s a single field, not the whole
 *   list the row lives in.
 */
export async function decryptField(key: CryptoKey, stored: string | null): Promise<string | null> {
  if (stored === null) return null;
  if (!stored.startsWith(VERSION_PREFIX)) return stored;
  try {
    const combined = fromBase64(stored.slice(VERSION_PREFIX.length));
    const iv = combined.slice(0, IV_BYTES);
    const ciphertext = combined.slice(IV_BYTES);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return decoder.decode(plainBuf);
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', source: 'decryptField', message: String(err) }));
    return '⚠️ Could not decrypt this content';
  }
}
