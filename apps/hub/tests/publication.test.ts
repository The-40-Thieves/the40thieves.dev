import { verifiedExcerpts } from '../src/lib/excerpts.ts';
import { toolAtlas } from '../src/lib/tool-atlas.ts';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  docsHome,
  guideRevision,
  publicationUrl,
  publishedGuides,
  sitemapIds,
} from '@the40thieves/manifest/publication';
import { filterPublication, snapshotSchema } from '../src/lib/mintlify.ts';
import { loadSnapshot } from '../src/loaders/mintlify.ts';
import { readHubOverrides, toEntries, type OrganizationResponse } from '../src/loaders/github.ts';

const ids = ['agent-graph', 'agent-graph/file-history', 'caravanserai'];
const list = ids.map((id) => '- [' + id + '](' + docsHome + id + '.md)').join('\n');
const full = ids
  .map((id) => '# ' + id + '\nSource: ' + docsHome + id + '\n\nPublished text')
  .join('\n\n');
const map = (locations: string[]) =>
  '<urlset>' +
  locations.map((id) => '<url><loc>' + docsHome + id + '</loc></url>').join('') +
  '</urlset>';
const pages = publishedGuides(list, full, sitemapIds(map(ids)));
const verifiedAt = '2026-12-01T10:00:00.000Z';
const previous = { version: 1, verifiedAt, stale: false, pages, revision: guideRevision(pages) };
const raw = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'fixtures/github-org.json'), 'utf8'),
) as OrganizationResponse;
const projects = toEntries(
  raw,
  readHubOverrides(resolve(import.meta.dirname, '../content/hub')),
  verifiedAt,
);
function mockFeeds(previousData: unknown, inputs: Record<string, string> = {}) {
  vi.stubEnv('HUB_DOCS_FIXTURE', undefined);
  vi.stubEnv('HUB_GITHUB_FIXTURE', undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string) => {
      const url = input.split('?')[0];
      if (url === publicationUrl) return Promise.resolve(Response.json(previousData));
      const value = inputs[url.slice(docsHome.length)];
      return Promise.resolve(value ? new Response(value) : new Response(null, { status: 503 }));
    }),
  );
}
beforeEach(() => {
  // Only stageNeon should supply a snapshot to these fixture-based tests.
  vi.stubEnv('HUB_NEON_RECOVERY', undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function stageNeon(value: unknown) {
  const dir = mkdtempSync(resolve(tmpdir(), 'hub-recovery-'));
  const path = resolve(dir, 'neon-recovery.json');
  writeFileSync(path, JSON.stringify(value));
  vi.stubEnv('HUB_NEON_RECOVERY', path);
  return () => {
    rmSync(dir, { recursive: true });
  };
}

test('Neon recovery requires current visibility when the public artifact is unavailable', async ({
  onTestFinished,
}) => {
  onTestFinished(stageNeon(previous));
  mockFeeds(null);
  await expect(loadSnapshot()).rejects.toThrow();
  mockFeeds(null, { 'sitemap.xml': map(ids.slice(1)) });
  expect(await loadSnapshot()).toEqual({
    ...previous,
    stale: true,
    pages: pages.slice(1),
    revision: guideRevision(pages.slice(1)),
  });
});

test('Neon recovery honors public withdrawals and the current sitemap', async ({
  onTestFinished,
}) => {
  onTestFinished(stageNeon(previous));
  const remaining = pages.slice(1);
  mockFeeds(
    { ...previous, stale: true, pages: remaining, revision: guideRevision(remaining) },
    {
      'sitemap.xml': map(ids.slice(0, 2)),
    },
  );
  expect(await loadSnapshot()).toEqual({
    ...previous,
    stale: true,
    pages: [pages[1]],
    revision: guideRevision(pages.slice(1, 2)),
  });
});

test('a corrupt Neon snapshot cannot displace a valid public fallback', async ({
  onTestFinished,
}) => {
  onTestFinished(stageNeon({ ...previous, revision: '0'.repeat(64) }));
  mockFeeds(previous);
  expect(await loadSnapshot()).toEqual({ ...previous, stale: true });
});

test('partial or unavailable feeds retain the last verified revision and timestamp without caching bodies', async () => {
  mockFeeds(previous, {
    'llms.txt': list,
    'llms-full.txt': full.slice(0, full.lastIndexOf('#')),
    'sitemap.xml': map(ids),
  });
  const snapshot = await loadSnapshot();
  expect(snapshot).toEqual({ ...previous, stale: true });
  expect(JSON.stringify(snapshot)).not.toContain('Published text');
  mockFeeds(snapshot);
  expect(await loadSnapshot()).toEqual(snapshot);
});
test('an outage cannot republish a withdrawn guide, a delisted repository or a private project', async () => {
  mockFeeds(previous, { 'sitemap.xml': map(['caravanserai', 'agent-graph/file-history']) });
  const snapshot = await loadSnapshot();
  expect(snapshot.pages.map((p) => p.id)).toEqual(['agent-graph/file-history', 'caravanserai']);
  const visible = filterPublication(
    projects.map((p) => ({ ...p, listed: p.slug !== 'caravanserai' })),
    snapshot.pages,
  );
  expect(visible.entries.some((p) => p.slug === 'caravanserai')).toBe(false);
  expect(visible.entries.find((p) => p.slug === 'agent-graph')?.hub?.docs_url).toBeUndefined();
  expect(visible.guides.map((p) => p.id)).toEqual(['agent-graph/file-history']);
  expect(
    filterPublication(
      projects.filter((p) => p.slug !== 'agent-graph'),
      visible.guides,
    ).guides,
  ).toEqual([]);
  expect(snapshotSchema.parse(snapshot).revision).not.toBe(previous.revision);
});
test('a withdrawn overview cannot resurface as a homepage in project HTML or Markdown', () => {
  const project = projects.find((p) => p.slug === 'reliquary-tc');
  if (!project?.homepage) throw new Error('Expected Reliquary homepage fixture');
  expect(project.homepage).toBe(docsHome + 'reliquary-tc');
  const { entries } = filterPublication([project], pages);
  expect(entries[0].homepage).toBeNull();
  expect(entries[0].hub?.docs_url).toBeUndefined();
  const filtered = (homepage: string) =>
    filterPublication(
      projects.map((p) => (p === project ? { ...p, homepage } : p)),
      pages,
    ).entries.find((p) => p.slug === project.slug)?.homepage;
  expect(filtered(project.homepage + '/?ref=hub#install')).toBeNull();
  expect(filtered(project.homepage + '/index')).toBeNull();
  expect(filtered('example.org')).toBeNull();
  for (const url of [
    docsHome,
    'https://example.org/',
    docsHome + 'agent-graph/#install',
    docsHome + 'agent-graph/index',
  ])
    expect(filtered(url)).toBe(url);
});
test('two matching feeds can withdraw a guide during a sitemap outage without publishing edits', async () => {
  mockFeeds(previous, {
    'llms.txt':
      list.split('\n').slice(1).join('\n') + '\n- [New](' + docsHome + 'agent-graph/new.md)',
    'llms-full.txt':
      full
        .slice(full.indexOf('# agent-graph/file-history'))
        .replace('Published text', 'Unconfirmed edit') +
      '\n\n# New\nSource: ' +
      docsHome +
      'agent-graph/new\n\nUnconfirmed addition',
  });
  const snapshot = await loadSnapshot();
  expect(snapshot.stale).toBe(true);
  expect(snapshot.pages).toEqual(previous.pages.slice(1));
  expect(snapshot.verifiedAt).toBe(verifiedAt);
});
test('a malformed partial sitemap cannot cause a mass withdrawal', async () => {
  mockFeeds(previous, {
    'sitemap.xml': map(['agent-graph']).replace('</urlset>', '<url></url></urlset>'),
  });
  expect(await loadSnapshot()).toEqual({ ...previous, stale: true });
});
test('a fallback with a changed hash or external URL is rejected', async () => {
  mockFeeds({ ...previous, revision: '0'.repeat(64) });
  await expect(loadSnapshot()).rejects.toThrow('Inconsistent documentation snapshot');
  mockFeeds({
    ...previous,
    pages: pages.map((p) => ({ ...p, href: 'https://example.com/' + p.id })),
  });
  await expect(loadSnapshot()).rejects.toThrow();
});
test.each(['\r', '\r\n'])('line endings %j do not change guide revisions', (newline) => {
  expect(
    publishedGuides(
      list.replaceAll('\n', newline),
      full.replaceAll('\n', newline),
      sitemapIds(map(ids)),
    ),
  ).toEqual(pages);
});
test('body changes update a guide revision without changing titles or unrelated guides', () => {
  const next = publishedGuides(
    list,
    full.replace('Published text', 'Corrected text'),
    sitemapIds(map(ids)),
  );
  expect(next[0].revision).not.toBe(pages[0].revision);
  expect(next[1]).toEqual(pages[1]);
  expect(guideRevision(next)).not.toBe(previous.revision);
  expect(guideRevision([...pages].reverse())).toBe(previous.revision);
  expect(() => sitemapIds('<urlset><loc>https://example.org/path</loc></urlset>')).toThrow();
  expect(() => sitemapIds('<urlset>')).toThrow();
});
test('the built recovery snapshot contains only listed and searchable destinations', () => {
  const snapshot = snapshotSchema.parse(
    JSON.parse(readFileSync('dist/client/guide-index.json', 'utf8')) as unknown,
  );
  const search = JSON.parse(readFileSync('dist/client/search.json', 'utf8')) as {
    href: string;
    slug?: string;
    revision?: string;
  }[];
  for (const page of snapshot.pages) {
    expect(search.some((d) => d.slug === page.id.split('/')[0])).toBe(true);
    expect(search.find((d) => d.href === page.href)?.revision).toBe(page.revision);
  }
});

test('catalog-only names survive public and Neon recovery until the catalog is withdrawn', async ({
  onTestFinished,
}) => {
  const id = 'reliquary-tc/tools/tool-catalog';
  const href = docsHome + id;
  const locations = [...ids, id];
  const feeds = {
    'llms.txt': list + '\n- [Catalog](' + href + '.md)',
    'llms-full.txt':
      full +
      '\n\n# Catalog\nSource: ' +
      href +
      '\n\nPublished tool catalog.\n\n| `catalog_only` | read |',
  };
  mockFeeds(null, { ...feeds, 'sitemap.xml': map(locations) });
  const verified = snapshotSchema.parse(await loadSnapshot(new Date(verifiedAt)));
  expect(verified.stale).toBe(false);
  // A v1 reader strips the inventory fields before checking the index revision.
  const legacy = verified.pages.map(({ id, title, summary, href, revision }) => ({
    id,
    title,
    summary,
    href,
    revision,
  }));
  expect(guideRevision(legacy)).toBe(verified.revision);
  expect(snapshotSchema.safeParse({ ...verified, pages: legacy }).success).toBe(true);
  expect(verifiedExcerpts(verified.pages, feeds['llms-full.txt']).some((p) => p.id === id)).toBe(
    true,
  );
  const edited = verified.pages.map((p) => (p.id === id ? { ...p, catalogNames: ['other'] } : p));
  expect(snapshotSchema.safeParse({ ...verified, pages: edited }).success).toBe(false);
  const tools = (data: typeof verified) =>
    toolAtlas(
      [{ slug: 'reliquary-tc', listed: true, url: 'https://example.org', mcpb: null }],
      data.pages,
      [],
    )[0].tools;
  mockFeeds(verified);
  const recovered = await loadSnapshot();
  expect(recovered.stale).toBe(true);
  expect(tools(recovered)).toEqual([{ name: 'catalog_only', href }]);
  mockFeeds(recovered);
  expect(tools(await loadSnapshot())).toEqual(tools(recovered));
  // The other two feeds can narrow visibility, but cannot certify changed names.
  mockFeeds(recovered, {
    ...feeds,
    'llms-full.txt': feeds['llms-full.txt'].replace('catalog_only', 'pending'),
  });
  const noSitemap = await loadSnapshot();
  expect(noSitemap.stale).toBe(true);
  expect(tools(noSitemap)).toEqual(tools(recovered));
  onTestFinished(stageNeon(verified));
  mockFeeds(null, { 'sitemap.xml': map(locations) });
  expect(tools(await loadSnapshot())).toEqual(tools(recovered));
  mockFeeds(null, { 'sitemap.xml': map(ids) });
  expect(tools(await loadSnapshot())).toEqual([]);
});
