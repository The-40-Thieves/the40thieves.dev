import { expect, test } from 'vitest';

import { canonicalHref } from '../scripts/lib/canonical.ts';

test('finds the complete canonical link in either attribute order', () => {
  expect(canonicalHref('<link rel="stylesheet" href="/a"><link rel="canonical" href="/b">')).toBe(
    '/b',
  );
  expect(canonicalHref("<LINK\nHREF = '/c' REL = 'canonical' />")).toBe('/c');
});

test('does not borrow attributes from adjacent tags or malformed openings', () => {
  expect(canonicalHref('<link href="/a" <link rel="canonical">')).toBeUndefined();
  expect(canonicalHref('<link rel="canonical" <a href="/b">')).toBeUndefined();
  expect(canonicalHref('<link data-rel="canonical" href="/c">')).toBeUndefined();
  expect(canonicalHref('<link rel="canonical" data-href="/d">')).toBeUndefined();
});

test('ignores incomplete link openings and still finds a later valid link', () => {
  const incomplete = '<link '.repeat(20_000);
  expect(canonicalHref(incomplete)).toBeUndefined();
  expect(canonicalHref(incomplete + '<link href="/ok" rel="canonical">')).toBe('/ok');
});
