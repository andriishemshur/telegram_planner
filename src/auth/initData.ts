const MAX_AGE_SECONDS = 24 * 60 * 60;

export type InitDataUser = {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  language_code?: string;
};

export type VerifiedInitData = {
  user: InitDataUser;
  authDate: number;
};

const encoder = new TextEncoder();

async function hmacSha256(key: ArrayBuffer | Uint8Array, data: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data));
  return new Uint8Array(sig);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i]! ^ bb[i]!;
  return diff === 0;
}

/**
 * Verifies a raw Telegram Mini App initData query string.
 * Works on the raw string throughout — re-serialising a parsed object reorders
 * and re-encodes pairs and the hash never matches.
 * Returns the verified payload, or null for tampered/stale/malformed input.
 */
export async function verifyInitData(
  raw: string,
  botToken: string,
  now: Date = new Date(),
): Promise<VerifiedInitData | null> {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return null;
  }

  const hash = params.get('hash');
  if (!hash) return null;

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  // secret = HMAC_SHA256(key: "WebAppData", data: botToken)
  const secret = await hmacSha256(encoder.encode('WebAppData'), botToken);
  const expected = toHex(await hmacSha256(secret, dataCheckString));

  if (!timingSafeEqual(expected, hash)) return null;

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate)) return null;
  const ageSeconds = now.getTime() / 1000 - authDate;
  if (ageSeconds > MAX_AGE_SECONDS) return null;

  const userJson = params.get('user');
  if (!userJson) return null;
  let user: InitDataUser;
  try {
    user = JSON.parse(userJson);
  } catch {
    return null;
  }
  if (typeof user?.id !== 'number') return null;

  return { user, authDate };
}
