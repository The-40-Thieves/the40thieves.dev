import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { expect, test, vi } from 'vitest';

import { createGitHubDispatcher, requestRebuild, type Dispatch } from '../src/dispatch.ts';
import worker, { runScheduled, type Env } from '../src/index.ts';
import { FakeClock, FakeStore } from './fake-store.ts';

const at = Date.UTC(2026, 11, 13, 23, 7);
const rebuild = { source: 'github', event: 'push', subject: 'repo' } as const;

test('a failed activity credential check emits a failure event and still rejects the refresh', async () => {
  const scheduledTime = Date.UTC(2026, 11, 13, 23, 5);
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const waitUntil = vi.fn<(work: Promise<unknown>) => void>();
  try {
    const flush = worker.scheduled(
      { scheduledTime } as ScheduledController,
      { REBUILD_KV: new FakeStore(new FakeClock(scheduledTime)) } as unknown as Env,
      { waitUntil } as unknown as ExecutionContext,
    );
    await expect(waitUntil.mock.calls[0]?.[0]).rejects.toThrow(
      'Missing activity reader credentials',
    );
    await flush;
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('"cron":"github-activity","status":"failed"'),
    );
  } finally {
    log.mockRestore();
  }
});

test('only minutes 07, 22, 37 and 52 send uptime events across the UTC day boundary', async () => {
  const store = new FakeStore(new FakeClock(at));
  const send = vi.fn<Dispatch>(() => Promise.resolve());
  for (let minute = 0; minute < 60; minute++) {
    await runScheduled(at + minute * 60_000, store, send);
  }
  expect(send.mock.calls).toEqual(
    [0, 15, 30, 45].map((minute) => [
      { source: 'timer', scheduledAt: new Date(at + minute * 60_000).toISOString() },
    ]),
  );
  expect(store.puts).toEqual([]);
});

test('the timer sends the exact event consumed by uptime and leaves manual testing enabled', async () => {
  const calls: unknown[] = [];
  const send = createGitHubDispatcher({
    owner: 'example',
    repo: 'site',
    now: () => at + 64_000,
    token: () => Promise.resolve('fake'),
    fetchImpl: (_url, init) => {
      calls.push(JSON.parse(init?.body as string) as unknown);
      return Promise.resolve(new Response(null, { status: 204 }));
    },
  });
  await runScheduled(at, new FakeStore(new FakeClock(at)), send);
  expect(calls).toEqual([
    {
      event_type: 'site-uptime',
      client_payload: {
        source: 'timer',
        scheduledAt: new Date(at).toISOString(),
        at: new Date(at + 64_000).toISOString(),
      },
    },
  ]);
  const workflow = (name: string) =>
    readFileSync(new URL('../../../.github/workflows/' + name + '.yml', import.meta.url), 'utf8');
  expect(workflow('uptime')).toMatch(/repository_dispatch:\s+types: \[site-uptime\]/);
  expect(workflow('uptime')).toContain('workflow_dispatch:');
  expect(workflow('uptime')).toContain('test_notification:');
  expect(workflow('uptime')).not.toMatch(/^  schedule:/m);
  expect(workflow('deploy')).toMatch(/repository_dispatch:\s+types: \[rebuild\]/);
});

test('a failed uptime dispatch does not block a pending rebuild', async () => {
  const clock = new FakeClock(at - 60_000);
  const store = new FakeStore(clock);
  const send = vi.fn<Dispatch>((event) =>
    event.source === 'timer' ? Promise.reject(new Error('uptime failed')) : Promise.resolve(),
  );
  await requestRebuild(store, rebuild, send);
  await requestRebuild(store, rebuild, send);
  clock.advance(60_000);
  send.mockClear();
  await expect(runScheduled(at, store, send)).rejects.toThrow('uptime failed');
  expect(send).toHaveBeenCalledWith(rebuild);
  expect(send).toHaveBeenCalledTimes(2);
});

test('a KV outage does not suppress a due uptime event', async () => {
  const store = new FakeStore(new FakeClock(at));
  vi.spyOn(store, 'get').mockRejectedValue(new Error('unavailable'));
  const send = vi.fn<Dispatch>(() => Promise.resolve());
  await expect(runScheduled(at, store, send)).rejects.toThrow('unavailable');
  expect(send).toHaveBeenCalledWith({ source: 'timer', scheduledAt: new Date(at).toISOString() });
});
