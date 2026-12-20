import { expect, test } from 'vitest';
import { commitAtlas } from '../src/lib/atlas.ts';
import { docsHome, parseGuides, projectGuides } from '../src/lib/mintlify.ts';

function project(slug: string, digit = 'a') {
  return { slug, head: { sha: digit.repeat(40), committed_at: '2026-01-01T00:00:00Z' } };
}

test('the atlas is deterministic and a revision affects only its own height', () => {
  const list = [project('alpha'), project('beta'), project('gamma')];
  const original = commitAtlas(list);
  expect(commitAtlas(list)).toEqual(original);
  const changed = commitAtlas([list[0], project('beta', 'f'), list[2]]);
  expect(original.path).not.toEqual(changed.path);
  expect(changed.points[0]).toEqual(original.points[0]);
  expect(changed.points[2]).toEqual(original.points[2]);
  expect(changed.points[1].x).toBe(original.points[1].x);
  expect(changed.points.map((p) => p.number)).toEqual(['01', '02', '03']);
});
test('empty, single and extended catalogs have finite coordinates', () => {
  expect(commitAtlas([])).toEqual({ points: [], path: '' });
  expect(commitAtlas([project('only')]).points[0].x).toBe(50);
  const atlas = commitAtlas(Array.from({ length: 24 }, (_, i) => project(String(i))));
  expect(atlas.points).toHaveLength(24);
  expect(atlas.points.every((p) => p.x > 0 && p.x < 100 && p.y >= 60 && p.y <= 91)).toBe(true);
});
test.each([
  ['aetheris-rs', 'ssd-writes'],
  ['deepmind-math-ds', 'first-graph'],
  ['suavecitos-soundboost-ai-toolkit', 'first-audit'],
])('only expose verified task guides for %s', (slug, page) => {
  const href = docsHome + slug + '/' + page;
  const guides = parseGuides(['- [Example](' + href + '.md)'].join('\n'));
  expect(projectGuides(slug, guides).links.map((g) => g.href)).toEqual([href]);
  expect(projectGuides(slug, []).links).toEqual([]);
});
