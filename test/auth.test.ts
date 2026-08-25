import { describe, expect, it } from 'vitest';
import { apiFetch, makeInitData } from './helpers';

describe('initData auth', () => {
  it('accepts valid initData and creates the user', async () => {
    const initData = await makeInitData({ id: 9001, first_name: 'Auth', username: 'auth_user' });
    const res = await apiFetch(initData, '/api/me');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: { telegramId: string; username: string } };
    expect(body.user.telegramId).toBe('9001');
    expect(body.user.username).toBe('auth_user');
  });

  it('rejects a missing Authorization header', async () => {
    const res = await apiFetch(null, '/api/me');
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('invalid_init_data');
  });

  it('rejects tampered initData (payload changed after signing)', async () => {
    const initData = await makeInitData({ id: 9002 });
    const tampered = initData.replace('9002', '9003');
    const res = await apiFetch(tampered, '/api/me');
    expect(res.status).toBe(401);
  });

  it('rejects initData signed with the wrong bot token', async () => {
    const initData = await makeInitData({ id: 9004 }, { botToken: 'attacker-token' });
    const res = await apiFetch(initData, '/api/me');
    expect(res.status).toBe(401);
  });

  it('rejects stale initData (auth_date older than 24h)', async () => {
    const staleDate = Math.floor(Date.now() / 1000) - 25 * 60 * 60;
    const initData = await makeInitData({ id: 9005 }, { authDate: staleDate });
    const res = await apiFetch(initData, '/api/me');
    expect(res.status).toBe(401);
  });

  it('rejects malformed initData', async () => {
    for (const bad of ['', 'not-a-querystring', 'user=%7B%7D&auth_date=1']) {
      const res = await apiFetch(bad, '/api/me');
      expect(res.status).toBe(401);
    }
  });
});
