import { describe, expect, it } from 'vitest';
import { decryptField, encryptField, importEncryptionKey } from '../src/lib/crypto';

const KEY_A = 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=';
const KEY_B = 'OTg3NjU0MzIxMDk4NzY1NDMyMTA5ODc2NTQzMjEwOTg=';

describe('encryptField / decryptField', () => {
  it('round-trips a plain value', async () => {
    const key = await importEncryptionKey(KEY_A);
    const encrypted = await encryptField(key, 'buy milk');
    expect(encrypted).not.toBeNull();
    expect(encrypted).not.toBe('buy milk');
    expect(await decryptField(key, encrypted)).toBe('buy milk');
  });

  it('passes null straight through both directions', async () => {
    const key = await importEncryptionKey(KEY_A);
    expect(await encryptField(key, null)).toBeNull();
    expect(await decryptField(key, null)).toBeNull();
  });

  it('handles empty strings, unicode, and long text', async () => {
    const key = await importEncryptionKey(KEY_A);
    for (const text of ['', 'Заплатить склад 🎉', 'x'.repeat(10_000)]) {
      const encrypted = await encryptField(key, text);
      expect(await decryptField(key, encrypted)).toBe(text);
    }
  });

  it('produces a different ciphertext each time (random IV, never reused)', async () => {
    const key = await importEncryptionKey(KEY_A);
    const a = await encryptField(key, 'same input');
    const b = await encryptField(key, 'same input');
    expect(a).not.toBe(b);
    expect(await decryptField(key, a)).toBe('same input');
    expect(await decryptField(key, b)).toBe('same input');
  });

  it('is tagged with a version prefix, not raw ciphertext', async () => {
    const key = await importEncryptionKey(KEY_A);
    const encrypted = await encryptField(key, 'hello');
    expect(encrypted).toMatch(/^v1:/);
  });

  it('treats a value with no version prefix as legacy plaintext', async () => {
    // This is what makes a zero-downtime migration possible: rows written
    // before encryption existed must keep reading correctly the moment the
    // new code deploys, before any backfill has touched them.
    const key = await importEncryptionKey(KEY_A);
    expect(await decryptField(key, 'plain old value')).toBe('plain old value');
  });

  it('cannot be decrypted with the wrong key', async () => {
    const keyA = await importEncryptionKey(KEY_A);
    const keyB = await importEncryptionKey(KEY_B);
    const encrypted = await encryptField(keyA, 'secret');
    const result = await decryptField(keyB, encrypted);
    expect(result).not.toBe('secret');
    expect(result).toContain('Could not decrypt');
  });

  it('detects tampering (GCM auth tag) instead of returning corrupted plaintext', async () => {
    const key = await importEncryptionKey(KEY_A);
    const encrypted = await encryptField(key, 'untampered');
    const flipped = encrypted!.slice(0, -2) + (encrypted!.at(-2) === 'A' ? 'B' : 'A') + encrypted!.at(-1);
    const result = await decryptField(key, flipped);
    expect(result).not.toBe('untampered');
  });
});
