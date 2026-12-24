import { test, expect } from 'vitest';
import { projectMap } from '../src/lib/project-map.ts';

const project = (slug: string, shell = '') => ({
  slug,
  name: slug,
  listed: true,
  hub: shell
    ? {
        tagline: slug,
        listed: true,
        docs_site: false,
        claim: { text: slug, source: 'https://example.com/', measured_on: '2026-12-23' },
        install: { shell },
      }
    : null,
});

test('the next catalog build changes routes, destinations and counts without a separate map file', () => {
  const a = project('agent-graph');
  const b = project('codecalc');
  const commands = 'brew install the-40-thieves/tap/';
  const source = project('homebrew-tap', commands + a.slug);
  const map = projectMap([a, b, source], [{ id: 'agent-graph', tools: [{ name: 'search' }] }]);
  expect(map.routes[0].projects.map((p) => [p.slug, p.tools])).toEqual([['agent-graph', 1]]);
  expect(map.other.map((n) => n.slug)).toEqual(['codecalc']);
  const next = projectMap(
    [a, b, project('homebrew-tap', commands + b.slug)],
    [{ id: 'codecalc', tools: [{ name: 'calc' }, { name: 'run' }] }],
  );
  expect(next.routes[0].projects.map((p) => [p.slug, p.tools])).toEqual([['codecalc', 2]]);
  expect(next.other.map((n) => n.slug)).toEqual(['agent-graph']);
  expect(next.maximum).toBe(2);
});

test('exclude hidden projects, unrelated commands and duplicate package references', () => {
  const command = 'scoop install the-40-thieves/agent-graph';
  const source = project(
    'scoop-bucket',
    [
      command,
      command,
      'scoop install third-party/codecalc',
      'scoop install the-40-thieves/private',
    ].join('\n'),
  );
  const map = projectMap(
    [source, project('agent-graph'), { ...project('private'), listed: false }, project('codecalc')],
    [],
  );
  expect(map.routes[0].projects.map((n) => n.slug)).toEqual(['agent-graph']);
  expect(map.other.map((n) => n.slug)).toEqual(['codecalc']);
  expect(projectMap([source], []).routes).toEqual([]);
  expect(projectMap([], []).maximum).toBe(1);
});
