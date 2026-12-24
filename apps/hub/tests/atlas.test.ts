import { expect, test } from 'vitest';
import { changesSince } from '../src/lib/atlas-changes.ts';
import { commitAtlas, revisionRidge } from '../src/lib/atlas.ts';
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
test('directory contours follow the seven commit digits shown in the atlas', () => {
  const path = revisionRidge('abcdef0123');
  expect(path).toEqual(revisionRidge('abcdef0456'));
  expect(path).not.toEqual(revisionRidge('abcdef1123'));
  expect(path).toMatch(/^M0 0 .*128 0$/);
  expect(path).not.toContain('NaN');
});

test('empty, single and extended catalogs have finite coordinates', () => {
  expect(commitAtlas([])).toEqual({ points: [], path: '', approaches: [] });
  expect(commitAtlas([project('only')]).points[0].x).toBe(50);
  const atlas = commitAtlas(Array.from({ length: 24 }, (_, i) => project(String(i))));
  expect(atlas.points).toHaveLength(24);
  expect(atlas.approaches).toHaveLength(atlas.points.length);
  atlas.points.forEach(({ x, y }, i) => {
    expect(atlas.approaches[i].endsWith(' ' + String(x) + ' ' + String(y))).toBe(true);
  });
  expect(atlas.points.every((p) => p.x > 0 && p.x < 100 && p.y >= 60 && p.y <= 91)).toBe(true);
});
test('activity labels require a baseline and a changed public revision', () => {
  const current = { head: 'b', release: 'v2', guides: 'new' };
  expect(changesSince(undefined, current, false)).toEqual([]);
  expect(changesSince(undefined, current, true)).toEqual(['New project']);
  expect(changesSince(current, current, true)).toEqual([]);
  expect(changesSince({ ...current, guides: null }, current, true)).toEqual([]);
  expect(changesSince({ ...current, guides: '' }, current, true)).toEqual(['Docs updated']);
  expect(changesSince(current, { ...current, release: '', guides: '' }, true)).toEqual([]);
  expect(changesSince({ head: 'a', release: 'v1', guides: 'old' }, current, true)).toEqual([
    'New commit',
    'New release',
    'Docs updated',
  ]);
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
