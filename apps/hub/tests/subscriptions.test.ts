import { expect, test, vi, afterEach } from 'vitest';
import { drain, releaseHistory, unsubscribeLink } from '../src/lib/release-delivery.ts';
import {
  InvalidMail,
  MailRejected,
  subscribe,
  validToken,
  verifyChallenge,
  mail,
  origin,
} from '../src/lib/subscriptions.ts';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
test('only verified requests for listed projects queue confirmation; repeats are indistinguishable', async () => {
  const request = vi.fn(() => Promise.resolve(true)),
    send = vi.fn<(email: string, project: string, proof: string) => Promise<void>>(() =>
      Promise.resolve(),
    );
  const store = {
    request,
    cancelPending: vi.fn(() => Promise.resolve()),
    confirm: () => Promise.resolve(null),
    stop: () => Promise.resolve(),
  };
  const input = new URLSearchParams({
    project: 'audio-forge',
    email: 'A@Example.org',
    'cf-turnstile-response': 'example',
  });
  const tasks: Promise<void>[] = [];
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const attempt = async (checked: boolean) => {
    const status = await subscribe(
      input,
      new Set(['audio-forge']),
      store,
      () => Promise.resolve(checked),
      send,
      (task) => tasks.push(task),
    );
    await Promise.all(tasks);
    return status;
  };
  expect(await attempt(false)).toBe(403);
  expect(request).not.toHaveBeenCalled();
  expect(await attempt(true)).toBe(202);
  expect(send).toHaveBeenCalledWith('a@example.org', 'audio-forge', expect.any(String));
  request.mockResolvedValue(false);
  expect(await attempt(true)).toBe(202);
  expect(send).toHaveBeenCalledTimes(1);
  request.mockResolvedValue(true);
  input.set('email', "o'hara@example.org");
  send.mockRejectedValueOnce(Error('timeout'));
  expect(await attempt(true)).toBe(202);
  expect(send.mock.calls.at(-1)).toEqual(send.mock.calls.at(-2));
  send.mockRejectedValueOnce(Error('timeout')).mockRejectedValueOnce(new MailRejected());
  expect(await attempt(true)).toBe(202);
  expect(store.cancelPending).not.toHaveBeenCalled();
  send.mockRejectedValueOnce(new MailRejected('provider rejected'));
  expect(await attempt(true)).toBe(202);
  expect(store.cancelPending).not.toHaveBeenCalled();
  send.mockRejectedValueOnce(new InvalidMail('invalid payload'));
  expect(await attempt(true)).toBe(202);
  expect(log.mock.calls).toEqual(
    Array.from({ length: 3 }, () => ['Release confirmation delivery incomplete']),
  );
  expect(store.cancelPending).toHaveBeenCalledWith(send.mock.calls.at(-1)?.at(2));
  expect(await attempt(true)).toBe(202);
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
test('release mail keeps action tokens out of request URLs and carries an idempotency key', async () => {
  const stop = unsubscribeLink(crypto.randomUUID());
  expect(new URL(stop).origin).toBe(origin);
  expect(new URL(stop).search).toBe('?action=stop');
  expect(validToken(new URL(stop).hash.slice(1))).toBe(true);
  let options: RequestInit = {};
  vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
    options = init;
    return Promise.resolve(Response.json({}));
  });
  await mail('test', 'a@example.org', 'b@example.org', 'test', stop, 'batch');
  expect(new Headers(options.headers).get('Idempotency-Key')).toBe('batch');
  if (typeof options.body !== 'string') throw Error('Missing mail body');
  expect(JSON.parse(options.body)).toMatchObject({ text: stop });
});
test('validation failures stop automatic retries while rate limits remain retryable', async () => {
  for (const [status, name, message, invalid] of [
    [400, 'validation_error', 'Invalid recipient', true],
    [422, 'invalid_parameter', 'Invalid recipient', true],
    [422, 'invalid_from_address', '', false],
    [
      422,
      'validation_error',
      'Invalid `from` field. The email address needs to follow the format.',
      false,
    ],
    [422, 'validation_error', 'Invalid `to` field.', true],
    [422, 'validation_error', 'Invalid recipient domain.', true],
    [400, 'validation_error', 'API key is invalid', false],
    [429, 'rate_limit_exceeded', '', false],
  ] as const) {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ name, message }, { status })));
    const error = await mail('test', 'a@example.org', 'b@example.org', 'test', 'text', 'id').catch(
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(MailRejected);
    expect(error instanceof InvalidMail).toBe(invalid);
  }
});
test('failed attempts and removed members do not stall later pages', async () => {
  const jobs = Array.from({ length: 53 }, (_, i) => String(i));
  const completed: string[] = [];
  const rejected: string[] = [];
  const failures = await drain(
    {
      page: (cursor) =>
        Promise.resolve(jobs.slice(cursor === null ? 0 : Number(cursor) + 1).slice(0, 50)),
      claim: (id) =>
        Promise.resolve(
          id === '50'
            ? null
            : {
                attempt: 1,
                recipient: 'test@example.org',
                unsubscribe: crypto.randomUUID(),
                version: 'v1',
                link: 'notes',
              },
        ),
      refused: (id, attempt, invalid) => {
        rejected.push(id + '-' + String(attempt) + '-' + String(invalid));
        return Promise.resolve();
      },
      delivered: (id) => {
        completed.push(id);
        return Promise.resolve();
      },
    },
    (id) =>
      Number(id) < 50
        ? Promise.reject(
            id === '0' ? new MailRejected() : id === '1' ? new InvalidMail() : Error('failed'),
          )
        : Promise.resolve(),
  );
  expect(failures).toBe(50);
  expect(rejected).toEqual(['0-1-false', '1-1-true']);
  expect(completed).toEqual(['51', '52']);
});
test('lost database responses replay the lease and outcome without repeating the send', async () => {
  const claims: string[] = [];
  const refused = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(Error('timeout'))
    .mockResolvedValue(undefined);
  const delivered = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(Error('timeout'))
    .mockResolvedValue(undefined);
  const send = vi
    .fn<(id: string) => Promise<void>>()
    .mockRejectedValueOnce(new MailRejected())
    .mockResolvedValue(undefined);
  const failed = await drain(
    {
      page: (cursor) => Promise.resolve(cursor ? [] : ['a', 'b']),
      claim: (id, lease) => {
        claims.push(lease);
        if (claims.length === 1) return Promise.reject(Error('timeout'));
        return Promise.resolve({
          attempt: 1,
          recipient: id,
          unsubscribe: '',
          version: 'v1',
          link: 'notes',
        });
      },
      refused,
      delivered,
    },
    send,
  );
  expect(failed).toBe(1);
  expect(claims[0]).toEqual(claims[1]);
  expect(claims[2]).not.toEqual(claims[1]);
  expect(refused.mock.calls).toEqual([
    ['a', 1, false],
    ['a', 1, false],
  ]);
  expect(delivered.mock.calls).toEqual([['b'], ['b']]);
  expect(send).toHaveBeenCalledTimes(2);
});
test('public release history includes missed tags and skips drafts', async () => {
  const repo = 'https://github.com/The-40-Thieves/codecalc';
  const item = {
    tag_name: 'v1',
    html_url: repo + '/releases/tag/v1',
    published_at: '2026-01-01T00:00:00Z',
  };
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json([{ ...item, draft: true }, { ...item, prerelease: true }, item])),
  );
  const history = [];
  for await (const release of releaseHistory(repo)) history.push(release);
  expect(history).toEqual([{ tag: 'v1', published_at: item.published_at, url: item.html_url }]);
});
