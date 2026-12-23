import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { isAnotherWaiting, msUntilDue, publicKeyOf, sendReminder } from './send-reminder.mjs';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const key = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
const endpoint = 'https://push.example/secret-token';
const subscription = JSON.stringify({ endpoint, keys: {} });
const answering = (...statuses) => vi.fn(async () => new Response(null, { status: statuses.shift() }));
const send = (fetch, overrides = {}) => sendReminder({ subscription, key, fetch, retryDelayMs: 0, ...overrides });

describe('sendReminder', () => {
  it('sends an empty push with a valid VAPID signature', async () => {
    const fetch = answering(201);
    await send(fetch);
    const [url, { headers, body }] = fetch.mock.calls[0];
    expect(url).toBe(endpoint);
    expect(body).toBeUndefined();
    const [, token, publicKey] = /^vapid t=(.+), k=(.+)$/.exec(headers.Authorization);
    const [head, claims, signature] = token.split('.');
    expect(publicKey).toBe(publicKeyOf(privateKey));
    expect(
      verify(
        'sha256',
        Buffer.from(`${head}.${claims}`),
        { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true);
    const { aud, exp } = JSON.parse(Buffer.from(claims, 'base64url').toString());
    expect(aud).toBe('https://push.example');
    expect(exp - Date.now() / 1000).toBeLessThan(24 * 3600); // Apple's limit
  });

  it('retries temporary failures, but not permanent ones', async () => {
    const recovering = answering(503, 429, 201);
    await send(recovering);
    expect(recovering).toHaveBeenCalledTimes(3);

    const rejected = answering(403);
    await expect(send(rejected)).rejects.toThrow('HTTP 403');
    expect(rejected).toHaveBeenCalledTimes(1);

    await expect(send(answering(410))).rejects.toThrow('expired');
  });

  it('never puts the secrets into an error message', async () => {
    const offline = vi.fn(async () => {
      throw new Error(`cannot reach ${endpoint}`);
    });
    const errors = [
      await send(offline).catch((e) => e.message),
      await send(offline, { subscription: 'secret-token' }).catch((e) => e.message),
      await send(offline, { key: 'secret-token' }).catch((e) => e.message),
    ];
    for (const message of errors) {
      expect(message).toBeTypeOf('string');
      expect(message).not.toContain('secret-token');
    }
  });
});

describe('msUntilDue', () => {
  const minutes = (iso) => {
    const ms = msUntilDue(new Date(iso));
    return ms === null ? null : ms / 60_000;
  };

  it('waits for 22:00 in Germany, in winter and in summer', () => {
    expect(minutes('2026-12-23T18:00:00Z')).toBe(180);
    expect(minutes('2026-12-23T20:59:30Z')).toBe(0.5);
    expect(minutes('2026-07-01T17:00:00Z')).toBe(180);
    expect(minutes('2026-07-01T19:17:00Z')).toBe(43);
  });

  it('never sends late in the evening, at night or during the day', () => {
    // It happened: due at 22:00, started at 01:50.
    expect(minutes('2026-12-23T00:50:20Z')).toBeNull();
    expect(minutes('2026-12-23T21:00:00Z')).toBeNull();
    expect(minutes('2026-12-22T23:00:00Z')).toBeNull();
    expect(minutes('2026-12-23T17:59:59Z')).toBeNull();
    expect(minutes('2026-07-01T20:00:00Z')).toBeNull();
  });
});

describe('isAnotherWaiting', () => {
  const ask = (fetch) => isAnotherWaiting({ repository: 'a/b', runId: '20', token: 't', fetch });
  const running = (...ids) => vi.fn(async () => Response.json({ workflow_runs: ids.map((id) => ({ id })) }));

  it('leaves it to the earliest run', async () => {
    expect(await ask(running(20, 10))).toBe(true);
    expect(await ask(running(20))).toBe(false);
    expect(await ask(running(30, 20))).toBe(false);
  });

  it('sends anyway if GitHub does not answer', async () => {
    expect(await ask(answering(500))).toBe(false);
    expect(await ask(vi.fn(async () => { throw new Error('offline'); }))).toBe(false);
  });
});
