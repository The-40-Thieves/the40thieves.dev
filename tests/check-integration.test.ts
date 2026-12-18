import { test, expect } from 'vitest';
import {
  checkDeployment,
  checkIntegration,
  checkPages,
  checkSitemaps,
  loadActivity,
  trialWarnings,
} from '../scripts/check-integration.ts';
import { decodeTrialToken, TRIAL_ENTRIES } from '../apps/hub/src/lib/origin-trials.ts';
const repo = 'https://github.com/The-40-Thieves/agent-graph';
const project = {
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

test('checks both submitted sitemaps against the public directory', async () => {
  const loc = (path: string) => '<loc>https://the40thieves.dev/' + path + '</loc>';
  const index = loc('sitemap-0.xml');
  const hub = loc('') + loc('projects/') + loc('agent-graph/');
  const docs = '<loc>https://docs.the40thieves.dev/reliquary-tc</loc>';
  const load = (url: string) =>
    Promise.resolve(
      url.endsWith('/sitemap-index.xml') ? index : url.endsWith('/sitemap-0.xml') ? hub : docs,
    );
  expect(await checkSitemaps([project], load)).toEqual([]);
  expect(
    await checkSitemaps([project], () =>
      Promise.resolve(loc('') + loc('projects/') + '<!--' + loc('agent-graph/') + '-->'),
    ),
  ).toEqual([
    'Missing hub sitemap in index',
    'Missing from hub sitemap /agent-graph/',
    'Missing Reliquary landing page in docs sitemap',
  ]);
});

test('a sitemap timeout preserves the other results without inventing missing URLs', async () => {
  const errors = await checkSitemaps([project], (url) =>
    url.endsWith('/sitemap-0.xml') ? Promise.reject(new Error('timeout')) : Promise.resolve(''),
  );
  expect(errors).toEqual([
    'Sitemap failed for https://the40thieves.dev/sitemap-0.xml: Error: timeout',
    'Missing hub sitemap in index',
    'Missing Reliquary landing page in docs sitemap',
  ]);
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
