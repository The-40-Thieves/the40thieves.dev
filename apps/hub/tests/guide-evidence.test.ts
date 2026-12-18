import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { INSTALL_CLIENTS, type Manifest } from '@the40thieves/schemas';
import { projectMatch, projectTasks } from '@the40thieves/manifest/project-lookup';
import { passagesFor, validPage } from '@the40thieves/manifest/evidence';
import { docsHome, publishedGuides } from '@the40thieves/manifest/publication';
import { catalogSelection, highlightEvidence } from '../src/lib/guide.ts';
import { verifiedExcerpts } from '../src/lib/excerpts.ts';
import { searchGuides } from '../src/lib/guide-search.ts';

const manifest = JSON.parse(readFileSync('dist/client/manifest.json', 'utf8')) as Manifest;
const projects = manifest.projects
  .filter((p) => p.listed)
  .map((p) => ({
    slug: p.slug,
    name: p.name,
    repo: p.repo,
    install: Object.fromEntries(
      Object.entries(p.install).filter(
        (pair): pair is [string, string] => typeof pair[1] === 'string',
      ),
    ),
    summary: p.tagline,
  }));
const source = docsHome + 'agent-graph/file-history';
const header = '# Trace a file\nSource: ' + source + '\n\n## Confidence\n\n';
const body =
  header +
  'An inferred path depends on a working directory.\n\n~~~sql\nneverIndexCode\n~~~\n<!-- hidden text -->';
const load = (full: string) =>
  publishedGuides(
    '- [Trace a file](' + source + '.md)',
    full,
    new Set(['agent-graph/file-history']),
  );
const pages = verifiedExcerpts(load(body), body);
afterEach(() => vi.unstubAllGlobals());

test('a body-only edit replaces the searchable excerpt and retains a canonical citation', () => {
  const updated = body.replace('working directory', 'checkout location');
  expect(verifiedExcerpts(load(body), updated)).toEqual([]);
  const next = verifiedExcerpts(load(updated), updated);
  expect(next[0].revision).not.toBe(pages[0].revision);
  expect(passagesFor('Agent Graph checkout location', projects, next)).toMatchObject([
    {
      heading: 'Confidence',
      href: source,
      revision: next[0].revision,
      text: 'An inferred path depends on a checkout location.',
    },
  ]);
  for (const q of [
    'Caravanserai checkout location',
    'working directory',
    'neverIndexCode',
    'hidden text',
    'agent-graph',
  ])
    expect(passagesFor(q, projects, next)).toEqual([]);
  expect(passagesFor('checkout location', [], next)).toEqual([]);
  expect(validPage({ ...next[0], href: 'https://other.example/' })).toBe(false);
});
test('catalog tasks and every project/client pair stay deterministic', () => {
  const tasks = projects.flatMap((p) => projectTasks(p.slug).map((task) => ({ p, task })));
  expect(tasks.length).toBeGreaterThanOrEqual(35);
  for (const { p, task } of tasks) expect(projectMatch(task, p), task).toBeGreaterThan(0);
  for (const separator of ['vs', 'vs.', 'versus']) {
    expect(catalogSelection('Agent Graph ' + separator + ' Caravanserai', projects)).toMatchObject({
      view: 'compare',
      left: { slug: 'agent-graph' },
      right: { slug: 'caravanserai' },
    });
  }
  let cases = 0;
  for (const p of projects)
    for (const client of INSTALL_CLIENTS) {
      const answer = catalogSelection('Install ' + p.slug + ' for ' + client, projects);
      expect(answer).toMatchObject({ view: 'setup', project: p, client });
      if (answer?.view === 'setup')
        expect(answer.project.install[client] ?? null).toBe(
          manifest.projects.find((row) => row.slug === p.slug)?.install[client],
        );
      cases++;
    }
  expect(cases).toBeGreaterThanOrEqual(52);
});
test('a scoped question fetches one static project, never the question, and refuses a foreign page', async () => {
  const fetch = vi.fn(() =>
    Promise.resolve(Response.json([...pages, { ...pages[0], href: 'https://elsewhere.example/' }])),
  );
  vi.stubGlobal('fetch', fetch);
  const hits = await searchGuides(
    'Agent Graph working directory',
    projects,
    new AbortController().signal,
  );
  expect(hits.map((h) => h.href)).toEqual([source]);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    '/guide-passages/agent-graph.json',
    expect.anything(),
  );
});
test('missing sources and invalid model choices never generate a command', async () => {
  const signal = new AbortController().signal;
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  expect(await searchGuides('agent graph working directory', projects, signal)).toEqual([]);
  const hits = passagesFor('working directory', projects, pages);
  const release = vi.fn();
  const session = {
    prompt: vi
      .fn()
      .mockResolvedValueOnce('{"index":55,"text":"made up"}')
      .mockResolvedValueOnce('{"index":0}'),
    destroy: vi.fn(),
  };
  const ready = Promise.resolve({ session, release });
  expect(await highlightEvidence('why', hits, ready, signal)).toBeNull();
  expect(await highlightEvidence('why', hits, ready, signal)).toEqual({
    href: source,
    text: hits[0].text,
  });
  expect(release).toHaveBeenCalledTimes(2);
});
