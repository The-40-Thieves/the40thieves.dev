import { expect, test, vi } from 'vitest';
import {
  digest,
  docsHome,
  guideRevision,
  publicationUrl,
  publishedGuides,
  repositoryRevision,
  sitemapIds,
} from '../../../packages/manifest/src/publication.ts';
import { flushPending, requestRebuild, type Send } from '../src/dispatch.ts';
import { PUBLICATION_KEY, reconcile } from '../src/reconcile.ts';
import { FakeClock, FakeStore } from './fake-store.ts';

const start = Date.parse('2026-12-18T11:05:00Z');
const tick = 15 * 60 * 1000;
const url = docsHome + 'agent-graph';
const index = '- [Agent Graph](' + url + '/index.md): Run it';
const body = (text: string) => '# Agent Graph\nSource: ' + url + '/index\n\n' + text + '\n';
const sitemap =
  '<urlset><url><loc>' +
  docsHome.slice(0, -1) +
  '</loc></url><url><loc>' +
  url +
  '</loc></url></urlset>';
const revision = (text: string) =>
  guideRevision(publishedGuides(index, body(text), sitemapIds(sitemap)));

function scenario() {
  const clock = new FakeClock(start);
  const store = new FakeStore(clock);
  const send = vi.fn<Send>(() => Promise.resolve());
  const deployed = {
    version: 1,
    revision: revision('before'),
    repositories: digest('repo'),
    verifiedAt: new Date(start).toISOString(),
    stale: false,
    pages: [{ id: 'agent-graph' }],
  };
  const catalog = {
    repositories: deployed.repositories,
    slugs: new Set(['agent-graph']),
    removed: false,
  };
  const feed = { index, full: body('before'), sitemap, down: false };
  const request = vi.fn((input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    if (path === new URL(publicationUrl).pathname) return Promise.resolve(Response.json(deployed));
    if (feed.down) return Promise.resolve(new Response('', { status: 503 }));
    return Promise.resolve(
      new Response(
        path.endsWith('sitemap.xml')
          ? feed.sitemap
          : path.endsWith('llms.txt')
            ? feed.index
            : feed.full,
      ),
    );
  });
  const check = (delta = tick) => {
    clock.advance(delta);
    return reconcile(store, catalog, clock.now(), send, request);
  };
  return { check, store, send, clock, catalog, deployed, feed };
}

test('the first Worker rollout waits for the site artifact without dispatching a rebuild', async () => {
  const { store, catalog, send } = scenario();
  const result = await reconcile(store, catalog, start, send, () =>
    Promise.resolve(new Response(null, { status: 404 })),
  );
  expect(result).toEqual({ status: 'awaiting-snapshot', stale: true });
  expect(send).not.toHaveBeenCalled();
  expect(await store.get(PUBLICATION_KEY)).toBeNull();
});

test('overlapping ticks in a Worker isolate dispatch an urgent withdrawal once', async () => {
  const { catalog, check, send } = scenario();
  catalog.removed = true;
  const results = await Promise.all([check(0), check(0)]);
  expect(results.map((result) => result.status)).toEqual(['dispatched', 'in-progress']);
  expect(send).toHaveBeenCalledTimes(1);
});

test('an invalid snapshot fails before dispatch and releases the local guard', async () => {
  const { store, catalog, send, check } = scenario();
  await expect(
    reconcile(store, catalog, start, send, () =>
      Promise.resolve(new Response('<html>Unavailable</html>')),
    ),
  ).rejects.toThrow('Invalid deployed publication JSON');
  expect(await store.get(PUBLICATION_KEY)).toBeNull();
  expect((await check()).status).toBe('current');
  expect(send).not.toHaveBeenCalled();
});

test('a delayed body-only edit requires stable live evidence, and an actual deployment acknowledges it', async () => {
  const { feed, check, send, store, deployed } = scenario();
  expect((await check()).status).toBe('current');
  feed.full = '';
  expect((await check()).status).toBe('deferred');
  feed.full = body('corrected paragraph');
  expect((await check()).status).toBe('confirming');
  expect((await check(0)).status).toBe('confirming');
  expect(send).not.toHaveBeenCalled();
  expect((await check()).status).toBe('dispatched');
  expect((await check()).status).toBe('backoff');
  expect(send).toHaveBeenCalledTimes(1);
  deployed.revision = revision('corrected paragraph');
  expect((await check()).status).toBe('current');
  expect(await store.get(PUBLICATION_KEY)).toBeNull();
  expect((await check()).status).toBe('current');
  expect(send).toHaveBeenCalledTimes(1);
});

test('a feed outage preserves the retry checkpoint after a dispatch', async () => {
  const { feed, check, store, send } = scenario();
  feed.full = body('new content');
  expect((await check()).status).toBe('confirming');
  expect((await check()).status).toBe('dispatched');
  const checkpoint = await store.get(PUBLICATION_KEY);
  feed.down = true;
  expect((await check()).status).toBe('deferred');
  expect(await store.get(PUBLICATION_KEY)).toBe(checkpoint);
  feed.down = false;
  expect(await check()).toMatchObject({ status: 'dispatched', attempts: 2 });
  expect(send).toHaveBeenCalledTimes(2);
});

test('alternating feed outages cannot reset retries for a pending repository change', async () => {
  const { feed, catalog, check, send } = scenario();
  catalog.repositories = digest('changed repository list');
  expect((await check()).status).toBe('confirming');
  feed.down = true;
  expect(await check()).toMatchObject({ status: 'dispatched', attempts: 1 });
  feed.down = false;
  expect((await check()).status).toBe('backoff');
  expect(await check()).toMatchObject({ status: 'dispatched', attempts: 2 });
  feed.down = true;
  expect((await check()).status).toBe('backoff');
  feed.down = false;
  expect((await check()).status).toBe('backoff');
  expect(send).toHaveBeenCalledTimes(2);
});

test('an ordinary webhook deployment and transient feed changes do not trigger redundant builds', async () => {
  const { catalog, deployed, feed, check, send } = scenario();
  catalog.repositories = digest('next commit');
  expect((await check()).status).toBe('confirming');
  deployed.repositories = catalog.repositories;
  expect((await check()).status).toBe('current');
  feed.full = body('lagging CDN');
  await check();
  feed.full = body('before');
  await check();
  expect(send).not.toHaveBeenCalled();
});

test('missed updates reconcile during an outage, back off on failure and retry until deployed', async () => {
  const { catalog, check, send, feed, deployed } = scenario();
  feed.down = true;
  expect(await check()).toMatchObject({ status: 'deferred', stale: true });
  catalog.repositories = digest('missed push');
  await check();
  send.mockRejectedValueOnce(new Error('dispatch unavailable'));
  await expect(check()).rejects.toThrow('dispatch unavailable');
  expect((await check()).status).toBe('backoff');
  expect((await check()).status).toBe('dispatched');
  expect((await check(3 * tick)).status).toBe('backoff');
  expect((await check()).status).toBe('dispatched');
  deployed.repositories = catalog.repositories;
  deployed.stale = true;
  feed.down = false;
  expect((await check()).status).toBe('confirming');
  expect((await check()).status).toBe('dispatched');
  deployed.stale = false;
  expect((await check()).status).toBe('current');
});

test('withdrawals do not wait for stabilization and a locked dispatch is flushed once', async () => {
  const { store, clock, send, feed, catalog, check } = scenario();
  feed.down = true;
  catalog.removed = true;
  await requestRebuild(store, { source: 'github', event: 'push', subject: 'public' }, send);
  expect((await check(0)).status).toBe('coalesced');
  clock.advance(61000);
  expect(await flushPending(store, send)).toBe('dispatched');
  expect(send.mock.calls[1]?.[0].event).toBe('publication.reconcile');
  expect(send).toHaveBeenCalledTimes(2);
});

test('a sitemap withdrawal during publication lag triggers cleanup', async () => {
  const { feed, check } = scenario();
  feed.sitemap = sitemap.replace(url, docsHome + 'other');
  expect(await check()).toMatchObject({ status: 'dispatched', stale: true });
});

test('the revision ignores generated profile churn and captures release edits and removals', () => {
  const repo = {
    url: 'https://github.com/The-40-Thieves/agent-graph',
    head: { sha: 'a' },
    topics: ['a', 'b'],
    description: null,
    homepage: null,
    release: null,
  };
  const profile = { ...repo, url: 'https://github.com/The-40-Thieves/.github' };
  expect(repositoryRevision([repo, profile])).toBe(
    repositoryRevision([
      { ...profile, head: { sha: 'b' } },
      { ...repo, topics: ['b', 'a'] },
    ]),
  );
  const release = { tag: 'v1', name: null, published_at: 'date', body: 'first', prerelease: false };
  expect(repositoryRevision([{ ...profile, release }])).toBe(repositoryRevision([profile]));
  const website = { ...repo, url: 'https://github.com/The-40-Thieves/the40thieves.dev' };
  expect(repositoryRevision([{ ...website, release }])).not.toBe(repositoryRevision([website]));
  const released = repositoryRevision([{ ...repo, release }]);
  expect(released).not.toBe(
    repositoryRevision([{ ...repo, release: { ...release, body: 'updated' } }]),
  );
  expect(released).not.toBe(repositoryRevision([repo]));
  expect(repositoryRevision([repo])).not.toBe(repositoryRevision([]));
});
