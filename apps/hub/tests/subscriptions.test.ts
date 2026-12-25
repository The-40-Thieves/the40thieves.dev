import { expect, test, vi, afterEach } from 'vitest';
import { subscribe, validToken, verifyChallenge, mail, origin } from '../src/lib/subscriptions.ts';
afterEach(() => {
  vi.unstubAllGlobals();
});
test('only verified requests for listed projects queue confirmation; repeats are indistinguishable', async () => {
  const request = vi.fn(() => Promise.resolve(true)),
    send = vi.fn(() => Promise.resolve());
  const store = { request, confirm: () => Promise.resolve(true), stop: () => Promise.resolve() };
  const input = new URLSearchParams({
    project: 'audio-forge',
    email: 'A@Example.org',
    'cf-turnstile-response': 'example',
  });
  const attempt = (checked: boolean) =>
    subscribe(input, new Set(['audio-forge']), store, () => Promise.resolve(checked), send);
  expect(await attempt(false)).toBe(403);
  expect(request).not.toHaveBeenCalled();
  expect(await attempt(true)).toBe(202);
  expect(send).toHaveBeenCalledWith('a@example.org', 'audio-forge', expect.any(String));
  request.mockResolvedValue(false);
  expect(await attempt(true)).toBe(202);
  expect(send).toHaveBeenCalledTimes(1);
  input.set('project', 'not-listed');
  expect(await attempt(true)).toBe(400);
  expect(validToken(crypto.randomUUID())).toBe(true);
  expect(validToken('bad')).toBe(false);
});
test('challenge must match both hostname and action', async () => {
  for (const [hostname, action, expected] of [
    ['the40thieves.dev', 'subscribe', true],
    ['example.org', 'subscribe', false],
    ['the40thieves.dev', 'relay', false],
  ] as const) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ success: true, hostname, action })),
    );
    expect(await verifyChallenge('test', 'example')).toBe(expected);
  }
});
test('release mail includes one-click unsubscribe and idempotency headers without sending', async () => {
  const stop = origin + '/subscription?stop=' + crypto.randomUUID();
  let options: RequestInit = {};
  vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
    options = init;
    return Promise.resolve(Response.json({}));
  });
  await mail('test', 'a@example.org', 'b@example.org', 'test', 'example', 'batch', stop);
  expect(new Headers(options.headers).get('Idempotency-Key')).toBe('batch');
  if (typeof options.body !== 'string') throw Error('Missing mail body');
  expect(JSON.parse(options.body)).toMatchObject({
    headers: {
      'List-Unsubscribe': '<' + stop + '>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
});
