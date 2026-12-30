import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { expect, test } from 'vitest';

import {
  catalog,
  externalHomepage,
  githubLinks,
  latestReleases,
  projectSummary,
} from '../src/lib/catalog.ts';
import {
  HUB_EXCLUDE_TOPIC,
  fetchOrganization,
  readHubOverrides,
  toEntries,
  type OrganizationResponse,
} from '../src/loaders/github.ts';

const fixturePath = resolve(import.meta.dirname, 'fixtures/github-org.json');
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as OrganizationResponse;
const overridesDir = resolve(import.meta.dirname, '../content/hub');
const fetchedAt = '2026-11-02T20:00:00.000Z';

const clone = () => structuredClone(fixture);

test('community maintenance releases cannot populate software downloads', () => {
  const raw = clone();
  const repos = raw.data.organization.repositories.nodes;
  const profile = repos.find((n) => n.name === '.github');
  const release = repos.find((n) => n.name === 'codecalc')?.latestRelease;
  if (!profile || !release) throw new Error('missing profile or release fixture');
  profile.latestRelease = {
    ...release,
    releaseAssets: {
      nodes: [
        {
          name: 'maintenance.zip',
          size: 1234,
          downloadUrl: profile.url + '/releases/download/v1/maintenance.zip',
        },
      ],
    },
  };
  const entry = toEntries(raw, new Map(), fetchedAt).find((p) => p.slug === 'github');
  expect(entry?.release).toBeNull();
  expect(entry?.releaseEvidence).toEqual([]);
  expect(entry?.downloads).toEqual([]);
});

test('release packages remain visible when signatures occupy the first page of links', () => {
  const raw = clone();
  const node = raw.data.organization.repositories.nodes.find((n) => n.name === 'codecalc');
  if (!node?.latestRelease) throw new Error('missing release fixture');
  const names = [
    ...Array.from({ length: 14 }, (_, i) => String(i) + '.sigstore.json'),
    'bundle.map',
    'SHA256SUMS',
    'SHASUMS256.txt',
    'codecalc-sbom.cyclonedx.json',
    'tool.zip.intoto.jsonl',
    'SHA256SUMS.asc',
    'tool.zip',
  ];
  node.latestRelease.releaseAssets = {
    nodes: names.map((name) => ({
      name,
      size: 1234,
      downloadUrl: node.url + '/releases/download/v1/' + name,
    })),
  };
  const entry = toEntries(raw, new Map(), fetchedAt).find((p) => p.slug === 'codecalc');
  expect(entry?.releaseEvidence?.slice(14).map(({ name, kind }) => [name, kind])).toEqual([
    ['SHA256SUMS', 'Checksums'],
    ['SHASUMS256.txt', 'Checksums'],
    ['codecalc-sbom.cyclonedx.json', 'Software bill of materials'],
    ['tool.zip.intoto.jsonl', 'Attestations'],
    ['SHA256SUMS.asc', 'Signatures'],
  ]);
  expect(entry?.downloads).toEqual([
    { name: 'tool.zip', size: 1234, url: node.url + '/releases/download/v1/tool.zip' },
  ]);
});

test('the public catalog combines repository files and hub overrides', () => {
  const entries = toEntries(clone(), readHubOverrides(overridesDir), fetchedAt);
  expect(entries).toHaveLength(16);
  const listed = entries.filter((entry) => entry.listed).map((entry) => entry.slug);
  expect(listed).toHaveLength(16);
  expect(entries.filter((p) => p.hub).map((p) => p.slug)).toEqual([
    'aetheris-rs',
    'agent-graph',
    'alexandria-mcp',
    'audio-forge',
    'caravanserai',
    'codecalc',
    'deepmind-math-ds',
    'homebrew-tap',
    'reliquary-tc',
    'scoop-bucket',
    'suavecitos-soundboost-ai-toolkit',
  ]);
  expect(entries.find((entry) => entry.slug === 'reliquary-tc')?.hub_source).toBe('hub');
  expect(entries.find((entry) => entry.slug === 'caravanserai')?.hub_source).toBe('hub');
  const codecalc = entries.find((entry) => entry.slug === 'codecalc');
  expect(codecalc?.hub_source).toBe('repo');
  expect(codecalc?.release?.tag).toBe('v0.13.0');
  expect(codecalc?.mcpb).not.toBeNull();
  expect(codecalc?.head.sha).toMatch(/^[0-9a-f]{40}$/);
});

test('a shuffled feed gives one alphabetical list and respects opt-outs', () => {
  const entries = toEntries(clone(), readHubOverrides(overridesDir), fetchedAt).reverse();
  const projects = catalog(entries);
  expect(projects.map((p) => p.slug)).toEqual(entries.map((p) => p.slug).sort());
  expect(catalog(entries.map((p) => ({ ...p, listed: false })))).toEqual([]);
});

test('opting out of the directory also hides the release from the shared list', () => {
  const entries = toEntries(clone(), readHubOverrides(overridesDir), fetchedAt);
  const releases = latestReleases(entries);
  const hidden = releases.at(0)?.entry.slug;
  expect(hidden).toBeDefined();
  expect(
    latestReleases(
      entries.map((entry) => (entry.slug === hidden ? { ...entry, listed: false } : entry)),
    ),
  ).toEqual(releases.slice(1));
});

test('slugs are url-safe and the taxonomy drops hub control topics', () => {
  const entries = toEntries(clone(), new Map(), fetchedAt);
  expect(entries.map((entry) => entry.slug)).toContain('suavecitos-soundboost-ai-toolkit');
  const own = entries.find((entry) => entry.slug === 'own-the-house');
  expect(own?.taxonomy).toEqual(own?.topics);
  expect(entries.filter((entry) => entry.hub).map((entry) => entry.slug)).toEqual([
    'alexandria-mcp',
    'audio-forge',
    'codecalc',
  ]);
});

test('a repo topic hub-exclude drops the repo entirely', () => {
  const raw = clone();
  const nodes = raw.data.organization.repositories.nodes;
  const target = nodes.find((node) => node.name === 'homebrew-tap');
  target?.repositoryTopics.nodes.push({ topic: { name: HUB_EXCLUDE_TOPIC } });
  const entries = toEntries(raw, new Map(), fetchedAt);
  expect(entries.map((entry) => entry.name)).not.toContain('homebrew-tap');
  expect(entries).toHaveLength(nodes.length - 1);
});

test('a hub.json in the repo wins over the hub-side file', () => {
  const raw = clone();
  const codecalc = raw.data.organization.repositories.nodes.find(
    (node) => node.name === 'codecalc',
  );
  const repoHub = {
    tagline: 'From the repo.',
    claim: {
      text: 'Fifty-one tools.',
      source: 'https://github.com/The-40-Thieves/codecalc',
      measured_on: '2026-11-01',
    },
    install: { shell: 'uvx codecalc' },
    listed: false,
  };
  if (codecalc) codecalc.hub = { text: JSON.stringify(repoHub) };
  const entry = toEntries(raw, readHubOverrides(overridesDir), fetchedAt).find(
    (candidate) => candidate.slug === 'codecalc',
  );
  expect(entry?.hub_source).toBe('repo');
  expect(entry?.hub?.tagline).toBe('From the repo.');
  expect(entry?.listed).toBe(false);
});

test('a repo hub.json may carry $schema and $comment; the loader drops them before the strict parse', () => {
  const raw = clone();
  const codecalc = raw.data.organization.repositories.nodes.find(
    (node) => node.name === 'codecalc',
  );
  const repoHub = {
    $schema: 'https://the40thieves.dev/schemas/hub.json',
    $comment: 'kept for maintainers',
    tagline: 'From the repo, with a schema pointer.',
    claim: {
      text: 'One number.',
      source: 'https://github.com/The-40-Thieves/codecalc',
      measured_on: '2026-11-03',
    },
    install: { shell: 'uvx codecalc' },
  };
  if (codecalc) codecalc.hub = { text: JSON.stringify(repoHub) };
  const entry = toEntries(raw, readHubOverrides(overridesDir), fetchedAt).find(
    (candidate) => candidate.slug === 'codecalc',
  );
  expect(entry?.hub_source).toBe('repo');
  expect(entry?.hub?.tagline).toBe('From the repo, with a schema pointer.');
  expect(entry?.hub).not.toHaveProperty('$schema');
});

test('a malformed hub.json fails with the repo, the file and the path in the message', () => {
  const raw = clone();
  const codecalc = raw.data.organization.repositories.nodes.find(
    (node) => node.name === 'codecalc',
  );
  if (codecalc) codecalc.hub = { text: '{"tagline":"TODO","install":{}}' };
  expect(() => toEntries(raw, new Map(), fetchedAt)).toThrow(/codecalc.*hub\.json.*tagline/s);
});

test('a malformed hub-side file names the file', () => {
  const overrides = new Map([
    ['agent-graph', { file: 'content/hub/agent-graph.json', raw: { tagline: 1 } }],
  ]);
  expect(() => toEntries(clone(), overrides, fetchedAt)).toThrow(/content\/hub\/agent-graph\.json/);
});

test('fetchOrganization refuses to run without a token', async () => {
  await expect(fetchOrganization({ org: 'The-40-Thieves', token: undefined })).rejects.toThrow(
    /GITHUB_TOKEN/,
  );
});

test('fetchOrganization sends one query with the org variable and a bearer token', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl: typeof fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init: init ?? {} });
    return Promise.resolve(new Response(JSON.stringify(fixture), { status: 200 }));
  };
  const raw = await fetchOrganization({ org: 'The-40-Thieves', token: 'tok', fetchImpl });
  expect(raw.data.organization.repositories.nodes).toHaveLength(16);
  expect(calls).toHaveLength(1);
  const headers = new Headers(calls[0]?.init.headers);
  expect(calls[0]?.url).toBe('https://api.github.com/graphql');
  expect(headers.get('authorization')).toBe('Bearer tok');
  const rawBody = calls[0]?.init.body;
  expect(typeof rawBody).toBe('string');
  const body = JSON.parse(rawBody as string) as { variables: { org: string } };
  expect(body.variables.org).toBe('The-40-Thieves');
});

test('fetchOrganization surfaces GraphQL errors instead of partial data', async () => {
  const fetchImpl: typeof fetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ errors: [{ message: 'Bad credentials' }] }), { status: 200 }),
    );
  await expect(
    fetchOrganization({ org: 'The-40-Thieves', token: 'tok', fetchImpl }),
  ).rejects.toThrow(/Bad credentials/);
});

test('catalog skips empty repositories and suppresses circular homepages', () => {
  const raw = clone();
  raw.data.organization.repositories.nodes[0].defaultBranchRef = null;
  const entries = toEntries(raw, new Map(), fetchedAt);
  expect(entries).toHaveLength(raw.data.organization.repositories.nodes.length - 1);
  const p = entries[0];
  const site = 'https://the40thieves.dev';
  for (const homepage of [
    site,
    site + '/' + p.slug + '/?a=b',
    site + '/docs/',
    'javascript:void(0)',
  ]) {
    expect(externalHomepage({ ...p, homepage }, site, '/docs')).toBeNull();
  }
  expect(externalHomepage({ ...p, homepage: 'https://example.org/article' }, site, null)).toBe(
    'https://example.org/article',
  );
  expect(
    githubLinks({ ...p, issuesEnabled: false, discussionsEnabled: false }).map((l) => l.label),
  ).not.toContain('Open issues');
  expect(
    githubLinks({ ...p, issuesEnabled: true, discussionsEnabled: true }).map((l) => l.label),
  ).toEqual(expect.arrayContaining(['Open issues', 'Discussions', 'Report an issue']));
});
test('empty descriptions fall back to readable introductory prose with links', () => {
  const p = toEntries(clone(), new Map(), fetchedAt)[0];
  const summary = projectSummary({
    ...p,
    hub: null,
    description: ' ',
    readme:
      '# Example\n\nRead the [public guide](https://example.org) to configure your first working installation.',
  });
  expect(summary).toBe('Read the public guide to configure your first working installation.');
});

test('project activity preserves zero counts and links to the correct repository', () => {
  const raw = clone();
  const node = raw.data.organization.repositories.nodes.find((n) => n.name === 'codecalc');
  if (!node?.defaultBranchRef) throw new Error('missing codecalc fixture');
  const tip = node.defaultBranchRef.target;
  node.hasIssuesEnabled = true;
  node.issues = { totalCount: 0 };
  node.pullRequests = { totalCount: 2 };
  node.milestones = { totalCount: 1 };
  tip.history = {
    nodes: [
      {
        oid: tip.oid,
        committedDate: tip.committedDate,
        messageHeadline: '  Correct\n   examples   ',
      },
    ],
  };
  tip.statusCheckRollup = { state: 'PENDING' };
  const project = toEntries(raw, new Map(), fetchedAt).find((p) => p.slug === 'codecalc');
  if (!project) throw new Error('missing project');
  expect(project.activity?.commits).toEqual([
    { sha: tip.oid, date: tip.committedDate, title: 'Correct examples' },
  ]);
  expect(project.activity?.checks).toBe('PENDING');
  const links = githubLinks(project);
  expect(links.map((l) => l.label)).toEqual(
    expect.arrayContaining(['Open issues (0)', 'Pull requests (2)', 'Milestones (1)']),
  );
  expect(links).toContainEqual({ label: 'Contributors', href: node.url + '/graphs/contributors' });
  expect(
    githubLinks({ ...project, issuesEnabled: false }).some((l) => l.href.endsWith('/issues')),
  ).toBe(false);
});

test('read-only installations retry without restricted fields and discard partial data', async () => {
  const requests: boolean[] = [];
  const fetchImpl: typeof fetch = (_url, init) => {
    if (typeof init?.body !== 'string') throw new Error('missing request body');
    const body = JSON.parse(init.body) as { variables: { withActivity: boolean } };
    requests.push(body.variables.withActivity);
    return Promise.resolve(
      Response.json(
        body.variables.withActivity
          ? {
              errors: [
                {
                  type: 'FORBIDDEN',
                  path: ['organization', 'repositories', 'nodes', 0, 'issues'],
                  message: 'Resource not accessible',
                },
              ],
              data: { organization: null },
            }
          : fixture,
      ),
    );
  };
  const raw = await fetchOrganization({ org: 'The-40-Thieves', token: 'tok', fetchImpl });
  expect(requests).toEqual([true, false]);
  expect(raw).toEqual(fixture);
});
