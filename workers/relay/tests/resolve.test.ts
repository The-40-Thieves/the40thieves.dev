import { expect, test } from 'vitest';

import { createDohResolver } from '../src/resolve.ts';

interface Rec {
  type: number;
  data: string;
  TTL?: number;
}

function body(records: Rec[] | undefined, status = 0): string {
  return JSON.stringify({
    Status: status,
    ...(records ? { Answer: records.map((r) => ({ name: 'x.example.com.', TTL: 60, ...r })) } : {}),
  });
}

/** A fake DoH endpoint: answers by the `type` query parameter and records every call. */
function fakeDoh(answers: { A?: string; AAAA?: string; status?: number } | 'throw') {
  const calls: { url: URL; init: RequestInit | undefined }[] = [];
  const fetchFn = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    calls.push({ url, init });
    if (answers === 'throw') return Promise.reject(new Error('network down'));
    const type = url.searchParams.get('type') as 'A' | 'AAAA';
    return Promise.resolve(
      new Response(answers[type] ?? body(undefined), { status: answers.status ?? 200 }),
    );
  }) as typeof fetch;
  return { fetchFn, calls };
}

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

const publicA = body([{ type: 1, data: '93.184.216.34' }]);
const publicAAAA = body([{ type: 28, data: '2606:2800:220:1:248:1893:25c8:1946' }]);

test('all public A and AAAA answers are ok', async () => {
  const { fetchFn, calls } = fakeDoh({ A: publicA, AAAA: publicAAAA });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('api.example.com')).toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  const first = calls[0]?.url;
  expect(first && first.origin + first.pathname).toBe('https://cloudflare-dns.com/dns-query');
  expect(calls.map((c) => c.url.searchParams.get('type')).sort()).toEqual(['A', 'AAAA']);
  expect(calls.every((c) => c.url.searchParams.get('name') === 'api.example.com')).toBe(true);
  for (const call of calls) {
    expect(new Headers(call.init?.headers).get('accept')).toBe('application/dns-json');
    expect(call.init?.redirect).toBe('manual');
    expect(call.init?.signal).toBeInstanceOf(AbortSignal);
  }
});

test('a host with A records and an empty AAAA answer is ok', async () => {
  const { fetchFn } = fakeDoh({ A: publicA });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('v4only.example.com')).toEqual({ ok: true });
});

test('an IPv6-only host is ok', async () => {
  const { fetchFn } = fakeDoh({ AAAA: publicAAAA });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('v6only.example.com')).toEqual({ ok: true });
});

test('a CNAME chain followed by public addresses is ok', async () => {
  const { fetchFn } = fakeDoh({
    A: body([
      { type: 5, data: 'edge.example.net.' },
      { type: 1, data: '93.184.216.34' },
    ]),
  });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('cname.example.com')).toEqual({ ok: true });
});

test('one private address among public ones is refused', async () => {
  const { fetchFn } = fakeDoh({
    A: body([
      { type: 1, data: '93.184.216.34' },
      { type: 1, data: '10.0.0.5' },
    ]),
    AAAA: publicAAAA,
  });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('mixed.example.com')).toEqual({ ok: false });
});

test('a private AAAA address is refused even when A is public', async () => {
  const { fetchFn } = fakeDoh({ A: publicA, AAAA: body([{ type: 28, data: '::ffff:10.0.0.1' }]) });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('v6private.example.com')).toEqual({ ok: false });
});

test('an address record whose data is not an address is refused', async () => {
  const { fetchFn } = fakeDoh({ A: body([{ type: 1, data: 'not-an-ip' }]) });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('junk.example.com')).toEqual({ ok: false });
});

test('an answer with only a CNAME and no address is refused', async () => {
  const cname = body([{ type: 5, data: 'elsewhere.example.net.' }]);
  const { fetchFn } = fakeDoh({ A: cname, AAAA: cname });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('dangling.example.com')).toEqual({ ok: false });
});

test('NXDOMAIN (Status 3) is refused', async () => {
  const { fetchFn } = fakeDoh({ A: body(undefined, 3), AAAA: body(undefined, 3) });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('nope.example.com')).toEqual({ ok: false });
});

test('a failing AAAA lookup refuses even when A is public', async () => {
  const { fetchFn } = fakeDoh({ A: publicA, AAAA: body(undefined, 2) });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('servfail6.example.com')).toEqual({ ok: false });
});

test('a thrown fetch is refused', async () => {
  const { fetchFn } = fakeDoh('throw');
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('down.example.com')).toEqual({ ok: false });
});

test('a non-200 is refused', async () => {
  const { fetchFn } = fakeDoh({ A: publicA, AAAA: publicAAAA, status: 503 });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('busy.example.com')).toEqual({ ok: false });
});

test('a 3xx is refused and never followed', async () => {
  const { fetchFn, calls } = fakeDoh({ A: publicA, AAAA: publicAAAA, status: 302 });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('moved.example.com')).toEqual({ ok: false });
  expect(calls).toHaveLength(2);
});

test('an unparsable body is refused', async () => {
  const { fetchFn } = fakeDoh({ A: '<html>oops</html>', AAAA: '{}' });
  const resolve = createDohResolver({ fetch: fetchFn, now: clock().now });
  expect(await resolve('garbage.example.com')).toEqual({ ok: false });
});

test('a late public answer cannot replace a newer block, even in the same millisecond', async () => {
  const slow = fakeDoh({ A: publicA, AAAA: publicAAAA });
  const fast = fakeDoh({ A: body([{ type: 1, data: '10.0.0.5' }]), AAAA: publicAAAA });
  const gate = Promise.withResolvers<boolean>();
  const resolve = createDohResolver({
    now: clock().now,
    fetch: async (input, init) => {
      if (slow.calls.length >= 2) return fast.fetchFn(input, init);
      const response = slow.fetchFn(input, init);
      await gate.promise;
      return response;
    },
  });
  const earlier = resolve('SLOW.example.com');
  expect(await resolve('slow.example.com')).toEqual({ ok: false });
  gate.resolve(true);
  expect(await earlier).toEqual({ ok: false });
  expect(await resolve('slow.example.com')).toEqual({ ok: false });
  expect(fast.calls).toHaveLength(2);
});

test('time spent waiting for the DNS answers counts toward the cache lifetime', async () => {
  const { fetchFn, calls } = fakeDoh({ A: publicA, AAAA: publicAAAA });
  const time = clock();
  const resolve = createDohResolver({ fetch: fetchFn, now: time.now });
  const pending = resolve('slow.example.com');
  time.advance(4_000);
  expect(await pending).toEqual({ ok: true });
  time.advance(55_999);
  await resolve('slow.example.com');
  expect(calls).toHaveLength(2);
  time.advance(1);
  await resolve('slow.example.com');
  expect(calls).toHaveLength(4);
});

test('a 60 s answer is resolved again at expiry for each host', async () => {
  const { fetchFn, calls } = fakeDoh({ A: publicA, AAAA: publicAAAA });
  const time = clock();
  const resolve = createDohResolver({ fetch: fetchFn, now: time.now });
  await resolve('cache.example.com');
  expect(calls).toHaveLength(2);
  time.advance(59_000);
  expect(await resolve('cache.example.com')).toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  await resolve('other.example.com');
  expect(calls).toHaveLength(4);
  time.advance(1_000);
  expect(await resolve('cache.example.com')).toEqual({ ok: true });
  expect(calls).toHaveLength(6);
  time.advance(58_999);
  await resolve('other.example.com');
  expect(calls).toHaveLength(6);
  time.advance(1);
  await resolve('other.example.com');
  expect(calls).toHaveLength(8);
  expect(calls.slice(-2).every((c) => c.url.searchParams.get('name') === 'other.example.com')).toBe(
    true,
  );
});

test.each([
  { A: body(undefined), AAAA: publicAAAA },
  { A: publicA, AAAA: body([]) },
  { A: body([{ type: 5, data: 'edge.example.net.', TTL: 600 }]), AAAA: publicAAAA },
])('rechecks missing address families after 30 seconds (%#)', async (answers) => {
  const { fetchFn, calls } = fakeDoh(answers);
  const time = clock();
  const resolve = createDohResolver({ fetch: fetchFn, now: time.now });
  expect(await resolve('single.example.com')).toEqual({ ok: true });
  time.advance(29_999);
  await resolve('single.example.com');
  expect(calls).toHaveLength(2);
  time.advance(1);
  await resolve('single.example.com');
  expect(calls).toHaveLength(4);
});

test.each([
  { alias: 40, v4: 90, v6: 120, seconds: 40 },
  { alias: 80, v4: 60, v6: 35, seconds: 35 },
  { alias: 80, v4: 0, v6: 70, seconds: 30 },
  { alias: 900, v4: 3600, v6: 1800, seconds: 300 },
])('uses the shortest bounded DNS lifetime ($seconds s)', async ({ alias, v4, v6, seconds }) => {
  const { fetchFn, calls } = fakeDoh({
    A: body([
      { type: 5, data: 'edge.example.net.', TTL: alias },
      { type: 1, data: '93.184.216.34', TTL: v4 },
    ]),
    AAAA: body([{ type: 28, data: '2606:2800:220:1:248:1893:25c8:1946', TTL: v6 }]),
  });
  const time = clock();
  const resolve = createDohResolver({ fetch: fetchFn, now: time.now });
  expect(await resolve('api.example.com')).toEqual({ ok: true });
  time.advance(seconds * 1000 - 1);
  await resolve('api.example.com');
  expect(calls).toHaveLength(2);
  time.advance(1);
  await resolve('api.example.com');
  expect(calls).toHaveLength(4);
});

test('a malformed lifetime does not extend the cache for an address denial', async () => {
  const { fetchFn, calls } = fakeDoh({
    A: body([{ type: 1, data: '10.0.0.5', TTL: -1 }]),
    AAAA: publicAAAA,
  });
  const time = clock();
  const resolve = createDohResolver({ fetch: fetchFn, now: time.now });
  expect(await resolve('api.example.com')).toEqual({ ok: false });
  time.advance(30_000);
  expect(await resolve('api.example.com')).toEqual({ ok: false });
  expect(calls).toHaveLength(4);
});

test('a failed lookup is cached for 30 s, not 300', async () => {
  const { fetchFn, calls } = fakeDoh('throw');
  const time = clock();
  const resolve = createDohResolver({ fetch: fetchFn, now: time.now });
  await resolve('flaky.example.com');
  expect(calls).toHaveLength(2);
  time.advance(29_000);
  await resolve('flaky.example.com');
  expect(calls).toHaveLength(2);
  time.advance(1_000);
  await resolve('flaky.example.com');
  expect(calls).toHaveLength(4);
});

test('the cache is per resolver, not global', async () => {
  const first = fakeDoh({ A: publicA });
  const second = fakeDoh({ A: publicA });
  const time = clock();
  await createDohResolver({ fetch: first.fetchFn, now: time.now })('same.example.com');
  await createDohResolver({ fetch: second.fetchFn, now: time.now })('same.example.com');
  expect(first.calls).toHaveLength(2);
  expect(second.calls).toHaveLength(2);
});
