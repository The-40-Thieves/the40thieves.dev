import { test, expect } from 'vitest';
import {
  checkDeployment,
  checkIntegration,
  checkPages,
  checkPublication,
  checkSitemaps,
  loadActivity,
  trialWarnings,
} from '../scripts/check-integration.ts';
import { decodeTrialToken, TRIAL_ENTRIES } from '../apps/hub/src/lib/origin-trials.ts';
import {
  digest,
  docsHome,
  guideRevision,
  publicationUrl,
} from '../packages/manifest/src/publication.ts';
const repo = 'https://github.com/The-40-Thieves/agent-graph';
const project = {
  docs: docsHome + 'agent-graph',
  repo,
  listed: true,
  slug: 'agent-graph',
  page: '/agent-graph/',
  release: { url: repo + '/releases/tag/v1' },
};
const profile = '[Agent Graph](https://the40thieves.dev/agent-graph/) · [Source](' + repo + ')';
const feed = project.release.url;
const activity = { at: new Date(0).toISOString(), rows: [{ repo }] };
test('consistency monitor detects stale, missing and extra entries', () => {
  expect(checkIntegration([project], profile, feed, activity, 100)).toEqual([]);
  expect(checkIntegration([project], profile, feed, activity, 900000)).toEqual([
    'GitHub activity is stale',
  ]);
  expect(
    checkIntegration([project], '', '', { ...activity, rows: [{ repo: 'unexpected' }] }, 950000),
  ).toHaveLength(5);
});

test('deployment check uses the newest outcome and never passes without one', () => {
  const run = (conclusion: string | null) => ({ conclusion, html_url: 'run', created_at: '' });
  expect(checkDeployment([run(null), run('cancelled'), run('success'), run('failure')])).toEqual(
    [],
  );
  for (const failed of ['failure', 'timed_out', 'startup_failure'])
    expect(checkDeployment([run(failed), run('success')])).toHaveLength(1);
  expect(checkDeployment([run(null), run('cancelled'), run('skipped')])).toHaveLength(1);
});

test('a page that fails to load is reported without hiding later pages', async () => {
  const pages = ['broken', 'unlinked', 'good'].map((slug) => ({
    ...project,
    slug,
    page: '/' + slug + '/',
  }));
  const load = async (url: string) => {
    if (url.endsWith('/broken/')) throw new Error('/broken/ HTTP 500');
    return Promise.resolve(
      new Response(
        '<link rel="canonical" href="' +
          url +
          '">' +
          (url.endsWith('/good/') ? 'href="' + repo + '"' : ''),
      ),
    );
  };
  expect(await checkPages(pages, load)).toEqual([
    'Page failed for broken: Error: /broken/ HTTP 500',
    'Missing source link on unlinked',
  ]);
});

test('a source link cannot hide a canonical pointing to another project', async () => {
  const html =
    '<link rel="canonical" href="https://the40thieves.dev/other/"><a href="' + repo + '">';
  expect(
    await checkPages([project], (url) =>
      Promise.resolve(
        new Response(
          url.endsWith('/agent-graph/') ? html : '<link rel=canonical href="' + url + '">',
        ),
      ),
    ),
  ).toEqual(['Incorrect canonical on agent-graph']);
});

test('checks home, directory and project indexing across HTML and edge headers', async () => {
  const errors = await checkPages([project], (url) =>
    Promise.resolve(
      new Response(
        '<link rel=canonical href="' +
          url +
          '"><a href="' +
          repo +
          '">' +
          (url.endsWith('/projects/') ? '<META content="nofollow, NOINDEX" name=Googlebot>' : ''),
        {
          headers: {
            'X-Robots-Tag': url.endsWith('/agent-graph/') ? 'googlebot: none' : 'bingbot: noindex',
          },
        },
      ),
    ),
  );
  expect(errors).toEqual([
    'Google indexing blocked on projects',
    'Google indexing blocked on agent-graph',
  ]);
});

test('missing or malformed activity leaves the other checks running without one error per project', async () => {
  const failure = await loadActivity(() => Promise.reject(new Error('/activity.json HTTP 204')));
  expect(failure.errors[0]).toContain('HTTP 204');
  expect(checkIntegration([project], '', '', failure.activity, 0)).toEqual([
    'Profile missing agent-graph',
    'Missing release for agent-graph',
  ]);
  for (const rows of [[], [null], [{}]]) {
    const invalid = await loadActivity(() => Promise.resolve(Response.json({ ...activity, rows })));
    expect(invalid.activity).toBeNull();
    expect(invalid.errors[0]).toContain('Invalid activity snapshot');
  }
  for (const ttl of [0, 60, 61]) {
    const stats = await loadActivity(() =>
      Promise.resolve(
        Response.json(activity, { headers: { 'cache-control': 'public, max-age=' + String(ttl) } }),
      ),
    );
    expect(stats.errors).toHaveLength(ttl > 60 ? 1 : 0);
  }
});

test('checks the hub sitemap and its index against the public directory', async () => {
  const loc = (path: string) => '<loc>https://the40thieves.dev/' + path + '</loc>';
  const index = loc('sitemap-0.xml');
  const hub = loc('') + loc('projects/') + loc('agent-graph/');
  const load = (url: string) => Promise.resolve(url.endsWith('/sitemap-index.xml') ? index : hub);
  expect(await checkSitemaps([project], load)).toEqual([]);
  expect(
    await checkSitemaps([project], () =>
      Promise.resolve(loc('') + loc('projects/') + '<!--' + loc('agent-graph/') + '-->'),
    ),
  ).toEqual(['Missing hub sitemap in index', 'Missing from hub sitemap /agent-graph/']);
});

test('a sitemap timeout preserves the other results without inventing missing URLs', async () => {
  const errors = await checkSitemaps([project], (url) =>
    url.endsWith('/sitemap-0.xml') ? Promise.reject(new Error('timeout')) : Promise.resolve(''),
  );
  expect(errors).toEqual([
    'Sitemap failed for https://the40thieves.dev/sitemap-0.xml: Error: timeout',
    'Missing hub sitemap in index',
  ]);
});

function publicationFixture() {
  const github = 'https://github.com/The-40-Thieves/';
  const listed = [
    project,
    ...[
      ['github', '.github/blob/main/CONTRIBUTING.md'],
      ['scoop-bucket', 'scoop-bucket#install'],
      ['homebrew-tap', 'homebrew-tap#install'],
      ['the40thieves-dev', 'the40thieves.dev#publishing'],
    ].map(([slug = '', path = '']) => ({ ...project, slug, docs: github + path })),
  ];
  const urls = [...listed.map((p) => p.docs), github + '.github/blob/main/SECURITY.md'];
  const guide = project.docs;
  const page = {
    id: project.slug,
    href: guide,
    title: 'Graph',
    summary: 'Start',
    revision: digest('Hello'),
  };
  const snapshot = { version: 1, stale: false, pages: [page], revision: guideRevision([page]) };
  const data = new Map([
    [docsHome, urls.map((url) => '<a href="' + url.replace(docsHome, '/') + '">Link</a>').join('')],
    [docsHome + 'sitemap.xml', '<urlset><url><loc>' + guide + '</loc></url></urlset>'],
    [docsHome + 'llms.txt', '- [Graph](' + guide + '/index.md): Start'],
    [docsHome + 'llms-full.txt', '# Graph\nSource: ' + guide + '\nHello'],
    [publicationUrl, JSON.stringify(snapshot)],
    [guide, '<link rel="canonical" href="' + guide + '">'],
    [github + 'scoop-bucket', '<h2 id="user-content-install">Install</h2>'],
    [github + 'homebrew-tap', '<h2 id="user-content-install">Install</h2>'],
    [github + 'specter', '<h2 id="user-content-quick-start">Quick Start</h2>'],
    [github + 'the40thieves.dev', '<h2 id="user-content-publishing">Publishing</h2>'],
    [github + '.github/blob/main/CONTRIBUTING.md', 'Contributing'],
    [github + '.github/blob/main/SECURITY.md', 'Security'],
  ]);
  const load = (url: string) => {
    const html = data.get(url.replace(/\?check=\d+$/, ''));
    if (html === undefined) return Promise.reject(new Error('Unavailable ' + url));
    return Promise.resolve(html);
  };
  return { data, listed, load, snapshot, github, page };
}

test('Morgiana links to public source without a guide or an installation claim', async () => {
  const { listed, load, data, github } = publicationFixture();
  const source = github + 'morgiana';
  const entry = { ...project, slug: 'morgiana', repo: source, docs: null };
  const url = source + '/tree/main/src';
  expect(await checkPublication([...listed, entry], load)).toEqual([
    'Guide destination failed for ' + url + ': Error: Unavailable ' + url,
  ]);
  data.set(url, 'Source');
  expect(await checkPublication([...listed, entry], load)).toEqual([]);
  expect(
    await checkPublication([...listed, { ...entry, docs: docsHome + 'morgiana' }], load),
  ).toEqual(['Incorrect source entry for morgiana']);
});

test('a hub-only Quick Start is checked when listed without requiring a Mintlify entry', async () => {
  const { listed, load, data, github } = publicationFixture();
  const url = github + 'specter';
  const docs = url + '#quick-start';
  data.delete(url);
  expect(await checkPublication(listed, load)).toEqual([]);
  const live = [...listed, { ...project, slug: 'specter', docs }];
  data.set(url, '<h2 id="user-content-quick-start">Quick Start</h2>');
  expect(await checkPublication(live, load)).toEqual([]);
  data.set(url, '<h2>Quick Start</h2>');
  expect(await checkPublication(live, load)).toEqual(['Missing GitHub heading ' + docs]);
});

test('the public guide check compares actual URLs and revisions, independent of catalog size', async () => {
  const { listed, load, data, page, snapshot } = publicationFixture();
  expect(await checkPublication(listed, load)).toEqual([]);
  for (const change of [
    { stale: true },
    { stale: undefined },
    { revision: 'old' },
    { pages: [] },
    { pages: [page, page] },
    { pages: [{ ...page, href: docsHome + 'other' }] },
    { pages: [{ ...page, revision: 'old' }] },
  ]) {
    data.set(publicationUrl, JSON.stringify({ ...snapshot, ...change }));
    expect((await checkPublication(listed, load)).length).toBeGreaterThan(0);
  }
  data.set(publicationUrl, JSON.stringify(snapshot));
  data.set(
    docsHome + 'llms-full.txt',
    (await load(docsHome + 'llms-full.txt')).replace('Hello', 'Changed'),
  );
  expect(await checkPublication(listed, load)).toContain('Missing or outdated guides: agent-graph');
});

test('only the four publication feeds use a shared fresh cache key and drift reports safe revision IDs', async () => {
  const { listed, load, snapshot, data } = publicationFixture();
  const urls: string[] = [];
  const stale = 'a'.repeat(64);
  data.set(publicationUrl, JSON.stringify({ ...snapshot, revision: stale }));
  const errors = await checkPublication(listed, (url) => {
    urls.push(url);
    return load(url);
  });
  const feeds = urls.filter((url) => url.includes('?'));
  expect(feeds.map((url) => url.split('?')[0]).sort()).toEqual(
    [
      docsHome + 'sitemap.xml',
      docsHome + 'llms.txt',
      docsHome + 'llms-full.txt',
      publicationUrl,
    ].sort(),
  );
  expect(new Set(feeds.map((url) => new URL(url).search)).size).toBe(1);
  expect(errors).toEqual([
    'Website guide index does not match Mintlify (site aaaaaaaaaaaa, docs ' +
      snapshot.revision.slice(0, 12) +
      ')',
  ]);
  data.set(publicationUrl, JSON.stringify({ ...snapshot, revision: 'untrusted log text' }));
  expect(await checkPublication(listed, load)).toEqual([
    expect.stringContaining('(site invalid, docs '),
  ]);
});

test('a replaced URL, broken canonical, missing directory link and unavailable policy all surface', async () => {
  const { listed, load, data, github } = publicationFixture();
  data.set(
    docsHome + 'sitemap.xml',
    '<urlset><url><loc>' + docsHome + 'other</loc></url></urlset>',
  );
  data.set(project.docs, '<link rel="canonical" href="' + docsHome + '">');
  data.set(github + 'scoop-bucket', '<h2>Install</h2>');
  data.set(github + 'homebrew-tap', '<h2>Install</h2>');
  data.delete(github + '.github/blob/main/SECURITY.md');
  data.set(docsHome, (await load(docsHome)).replace('/agent-graph', '/x'));
  expect(await checkPublication(listed, load)).toEqual(
    expect.arrayContaining([
      'Missing docs overview agent-graph',
      expect.stringContaining('Documentation feeds disagree'),
      'Incorrect docs canonical for ' + project.docs,
      'Docs directory missing ' + project.docs,
      'Missing GitHub heading ' + github + 'scoop-bucket#install',
      'Missing GitHub heading ' + github + 'homebrew-tap#install',
      expect.stringContaining('SECURITY.md'),
    ]),
  );
});

test('the catalog cannot redirect the monitor to an arbitrary URL', async () => {
  const { listed, load, data } = publicationFixture();
  data.delete(docsHome + 'llms.txt');
  const calls: string[] = [];
  const errors = await checkPublication(
    [...listed.slice(1), { ...project, docs: 'https://example.org' }],
    (url) => {
      calls.push(url);
      return load(url);
    },
  );
  expect(errors).toContain('Incorrect docs link for agent-graph');
  expect(errors).toContainEqual(expect.stringContaining('llms.txt'));
  expect(calls).toContain(project.docs);
  expect(calls).not.toContain('https://example.org');
});

test('warns a week before each WebMCP expiry and identifies malformed tokens without printing them', () => {
  for (const entry of TRIAL_ENTRIES) {
    const end = decodeTrialToken(entry.token).expiry * 1000;
    const firstWarning = end - 7 * 86400000;
    expect(trialWarnings([entry], firstWarning - 1)).toEqual([]);
    expect(trialWarnings([entry], firstWarning)).toEqual([
      entry.browser + ' WebMCP trial expires ' + new Date(end).toISOString(),
    ]);
    expect(trialWarnings([entry], end)).toEqual([
      entry.browser + ' WebMCP trial expired ' + new Date(end).toISOString(),
    ]);
  }
  expect(trialWarnings([{ browser: 'edge', token: 'malformed' }], 0)).toEqual([
    'edge WebMCP trial token could not be decoded',
  ]);
});
