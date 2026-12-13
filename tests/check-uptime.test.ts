import { expect, test, vi } from 'vitest';

import { checkUptime } from '../scripts/check-uptime.ts';

const home = 'https://the40thieves.dev/';
const docs = 'https://docs.the40thieves.dev/reliquary-tc';
const hub = home + 'healthz';
const mcp = home + 'mcp/healthz';
const hooks = 'https://hooks.the40thieves.dev/healthz';
const relay = 'https://relay.the40thieves.dev/v1/healthz';
const bodies: Record<string, string> = {
  [home]: `<link rel="canonical" href="${home}"><main id="main">`,
  [docs]: `<link href='${docs}' rel='canonical'>`,
  [hub]: '{"status":"ok","commit":"abc123"}',
  [mcp]: '{"ok":true,"generated_at":"2026-12-13T03:12:00Z"}',
  [hooks]: '{"ok":true}',
  [relay]: '{"ok":true,"configured":true,"paused":false}',
};

const skipWait = () => Promise.resolve();

function fixture(url: Parameters<typeof fetch>[0]) {
  if (typeof url !== 'string') throw new Error('expected a URL string');
  return bodies[url];
}

test('checks only the six public URLs with a timeout and rejects redirects', async () => {
  const request = vi.fn<typeof fetch>((url) => Promise.resolve(new Response(fixture(url))));
  const results = await checkUptime(request, skipWait);
  expect(results).toEqual(Object.keys(bodies).map((url) => ({ url, error: null, attempts: 1 })));
  expect(request).toHaveBeenCalledTimes(6);
  for (const [, options] of request.mock.calls) {
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(options).toEqual({ redirect: 'manual', signal: options?.signal });
  }
});

test('retries only the failing endpoint and accepts recovery on the last attempt', async () => {
  const wait = vi.fn(skipWait);
  let calls = 0;
  const results = await checkUptime((url) => {
    if (url === hub && ++calls < 3) return Promise.resolve(new Response(null, { status: 503 }));
    return Promise.resolve(new Response(fixture(url)));
  }, wait);
  expect(wait.mock.calls).toEqual([[10000], [10000]]);
  expect(results.filter((result) => result.attempts > 1)).toEqual([
    { url: hub, error: null, attempts: 3 },
  ]);
});

test.each([
  [home, `<main><link rel="canonical" href="/wrong"><a href="${home}">`],
  [docs, `<link data-rel="canonical" href="${docs}">`],
  [hub, '{"status":"ok"}'],
  [mcp, '{"ok":true,"generated_at":"invalid"}'],
  [hooks, '{"ok":false}'],
  [relay, '{"ok":true,"configured":true,"paused":true}'],
  [relay, '{"ok":true,"configured":false,"paused":false}'],
])('rejects an unhealthy HTTP 200 for %s', async (target, body) => {
  const results = await checkUptime(
    (url) => Promise.resolve(new Response(url === target ? body : fixture(url))),
    skipWait,
  );
  expect(results.filter((result) => result.error)).toEqual([
    { url: target, error: 'unexpected response', attempts: 3 },
  ]);
});

test('reports persistent failures without exposing response or exception text', async () => {
  const results = await checkUptime((url) => {
    if (url === home) return Promise.resolve(new Response('private', { status: 302 }));
    if (url === hub) return Promise.resolve(new Response('private'));
    if (url === hooks) return Promise.reject(new Error('private'));
    if (url === mcp) return Promise.reject(new DOMException('private', 'TimeoutError'));
    return Promise.resolve(new Response(fixture(url)));
  }, skipWait);
  expect(results.map((result) => result.error)).toEqual([
    'HTTP 302',
    null,
    'invalid JSON',
    'timeout',
    'request failed',
    null,
  ]);
  expect(JSON.stringify(results)).not.toContain('private');
});
