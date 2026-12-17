import { test, expect } from 'vitest';
import { checkDeployment, checkIntegration, checkPages } from '../scripts/check-integration.ts';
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
  const load = (url: string) =>
    url.endsWith('/broken/')
      ? Promise.reject(new Error('/broken/ HTTP 500'))
      : Promise.resolve(url.endsWith('/good/') ? 'href="' + repo + '"' : '');
  expect(await checkPages(pages, load)).toEqual([
    'Page failed for broken: Error: /broken/ HTTP 500',
    'Missing source link on unlinked',
  ]);
});
