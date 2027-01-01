import { generateKeyPairSync } from 'node:crypto';

import { expect, test, vi } from 'vitest';

import { isFullCheck, pushedRepository } from '../src/code-map.ts';
import { createEventSender } from '../src/dispatch.ts';
import worker, { type Env } from '../src/index.ts';
import { handleRequest, type HandlerDeps, type HandlerEnv } from '../src/handler.ts';
import { signGitHub } from '../src/signatures.ts';
import { FakeClock, FakeStore } from './fake-store.ts';

const env: HandlerEnv = {
  GITHUB_WEBHOOK_SECRET: 'gh-secret',
  CODE_MAP_WEBHOOK_SECRET: 'map-secret',
  DISPATCH_OWNER: 'The-40-Thieves',
  DISPATCH_REPO: 'the40thieves.dev',
  CODE_MAP_REPO: 'code-map',
};

function push(fullName = 'someone/quiet-repo', extra: Record<string, unknown> = {}) {
  return {
    ref: 'refs/heads/main',
    repository: { full_name: fullName, default_branch: 'main', private: true, fork: false },
    ...extra,
  };
}

async function request(payload: unknown, secret = 'map-secret', delivery = 'd-1', event = 'push') {
  const body = JSON.stringify(payload);
  return new Request('https://hooks.the40thieves.dev/code-map', {
    method: 'POST',
    headers: {
      'x-hub-signature-256': await signGitHub(secret, body),
      'x-github-event': event,
      'x-github-delivery': delivery,
    },
    body,
  });
}

function harness() {
  const clock = new FakeClock(1_762_300_000_000);
  const repos: string[] = [];
  const logs: Record<string, unknown>[] = [];
  const deps: HandlerDeps = {
    store: new FakeStore(clock),
    send: () => Promise.reject(new Error('a code-map push must never rebuild the hub')),
    reindex: (repo) => {
      repos.push(repo);
      return Promise.resolve();
    },
    now: clock.now,
    log: (entry) => {
      logs.push(entry);
    },
  };
  return { deps, repos, logs };
}

test('a private default-branch push reindexes that repository once, without logging its name', async () => {
  const h = harness();
  expect((await handleRequest(await request(push()), env, h.deps)).status).toBe(202);
  expect((await handleRequest(await request(push()), env, h.deps)).status).toBe(409);
  expect(h.repos).toEqual(['someone/quiet-repo']);
  expect(JSON.stringify(h.logs)).not.toContain('quiet-repo');
});

test('pushes that change nothing in the map are ignored', () => {
  const self = 'The-40-Thieves/code-map';
  expect(pushedRepository('push', push(), self)).toBe('someone/quiet-repo');
  expect(pushedRepository('push', push(self), self)).toBeNull();
  expect(pushedRepository('push', push('a/b', { ref: 'refs/heads/topic' }), self)).toBeNull();
  expect(pushedRepository('push', push('a/b', { deleted: true }), self)).toBeNull();
  expect(pushedRepository('push', push('a/b; rm -rf'), self)).toBeNull();
  expect(pushedRepository('release', push(), self)).toBeNull();
  expect(pushedRepository('push', null, self)).toBeNull();
});

test('a ping is a 204, so a new webhook shows as working', async () => {
  const h = harness();
  const response = await handleRequest(
    await request({ zen: 'x' }, 'map-secret', 'd-ping', 'ping'),
    env,
    h.deps,
  );
  expect(response.status).toBe(204);
  expect(h.repos).toEqual([]);
});

test('the rebuild secret does not open this route, and a missing secret is a 500', async () => {
  const h = harness();
  expect((await handleRequest(await request(push(), 'gh-secret'), env, h.deps)).status).toBe(401);
  const unset = { ...env, CODE_MAP_WEBHOOK_SECRET: undefined };
  expect((await handleRequest(await request(push()), unset, h.deps)).status).toBe(500);
  expect(h.repos).toEqual([]);
});

test('a failed dispatch is a 502 that hides the name and allows a redelivery', async () => {
  const h = harness();
  const { reindex } = h.deps;
  h.deps.reindex = (repo) => Promise.reject(new Error(`HTTP 404 for ${repo}`));
  expect((await handleRequest(await request(push()), env, h.deps)).status).toBe(502);
  expect(JSON.stringify(h.logs)).not.toContain('quiet-repo');
  h.deps.reindex = reindex;
  expect((await handleRequest(await request(push()), env, h.deps)).status).toBe(202);
});

test('the event names the repository in the payload', async () => {
  const calls: { url: string; body: unknown }[] = [];
  const sendEvent = createEventSender({
    owner: 'The-40-Thieves',
    repo: 'code-map',
    token: () => Promise.resolve('t'),
    fetchImpl: (url, init) => {
      calls.push({ url, body: JSON.parse(init?.body as string) });
      return Promise.resolve(new Response(null, { status: 204 }));
    },
  });
  await sendEvent('push', { repo: 'someone/quiet-repo' });
  expect(calls).toEqual([
    {
      url: 'https://api.github.com/repos/The-40-Thieves/code-map/dispatches',
      body: { event_type: 'push', client_payload: { repo: 'someone/quiet-repo' } },
    },
  ]);
});

test('a full check is due eight times a day, every three hours from 01:23 UTC', () => {
  const day = Date.UTC(2027, 0, 1);
  const due = Array.from({ length: 1440 }, (_, minute) => day + minute * 60_000)
    .filter(isFullCheck)
    .map((at) => new Date(at).toISOString().slice(11, 16));
  expect(due).toEqual(['01:23', '04:23', '07:23', '10:23', '13:23', '16:23', '19:23', '22:23']);
});

/** Runs the Worker's timer once against a pretend GitHub, which answers the event with `status`. */
async function tick(at: string, status: number) {
  const sent: { url: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (url.endsWith('/access_tokens'))
      return Promise.resolve(
        Response.json({ token: 't', expires_at: '2099-01-01T00:00:00Z' }, { status: 201 }),
      );
    if (!url.endsWith('/dispatches')) return Promise.resolve(new Response(null, { status: 200 }));
    sent.push({ url, body: JSON.parse(init?.body as string) });
    return Promise.resolve(new Response(null, { status }));
  });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const waiting: Promise<unknown>[] = [];
  try {
    await worker.scheduled(
      { scheduledTime: Date.parse(at), cron: '* * * * *', noRetry: () => undefined },
      {
        ...env,
        REBUILD_KV: new FakeStore(new FakeClock(Date.parse(at))),
        GH_APP_ID: '1',
        GH_APP_INSTALLATION_ID: '2',
        GH_APP_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }),
      } as unknown as Env,
      { waitUntil: (task: Promise<unknown>) => waiting.push(task) } as never,
    );
    return { sent, tasks: await Promise.allSettled(waiting) };
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}

test('the timer asks code-map, and only code-map, for a full check', async () => {
  const { sent, tasks } = await tick('2027-01-01T04:23:00Z', 204);
  expect(sent).toEqual([
    {
      url: 'https://api.github.com/repos/The-40-Thieves/code-map/dispatches',
      body: { event_type: 'all', client_payload: {} },
    },
  ]);
  expect(tasks.map((task) => task.status)).toEqual(['fulfilled']);
  expect((await tick('2027-01-01T04:24:00Z', 204)).sent).toEqual([]);
});

test('a full check that cannot be sent does not stop the rest of the timer', async () => {
  const { sent, tasks } = await tick('2027-01-01T04:23:00Z', 500);
  expect(sent).toHaveLength(1);
  expect(tasks.map((task) => task.status)).toEqual(['rejected']);
});
