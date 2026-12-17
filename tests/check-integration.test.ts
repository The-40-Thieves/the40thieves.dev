import { test, expect } from 'vitest';
import { checkIntegration } from '../scripts/check-integration.ts';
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
