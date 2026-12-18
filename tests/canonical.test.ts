import { expect, test } from 'vitest';

import { blocksGoogle, canonicalHref } from '../scripts/lib/canonical.ts';

test('only active Google and global directives block indexing', () => {
  const block = '<meta name=robots content="noindex,follow">';
  expect(blocksGoogle("<div title='" + block + "'></div>", null)).toBe(false);
  expect(blocksGoogle('<div title="<!-- <script>"></div>' + block, null)).toBe(true);
  expect(blocksGoogle('<meta name="robots"content="otherbot: noindex">', null)).toBe(false);
  expect(blocksGoogle('<meta name="robots"content="none">', null)).toBe(true);
  expect(
    canonicalHref(
      '<div data-hint="<link rel=canonical href=/fake>"><link rel="canonical"href="/real">',
    ),
  ).toBe('/real');
  expect(blocksGoogle('<template><template></template>' + block + '</template>', null)).toBe(false);
  expect(blocksGoogle('<template>' + block + '</template>' + block, null)).toBe(true);
  expect(blocksGoogle('<meta name=robots content=noindex "junk">', null)).toBe(true);
  expect(canonicalHref('<link rel=canonical href=/correct "junk">')).toBe('/correct');
  expect(blocksGoogle(block, null)).toBe(true);
  expect(blocksGoogle('<!--' + block + '--><script>' + block + '</script>', 'bingbot: none')).toBe(
    false,
  );
  expect(blocksGoogle('<meta name=robots content=nofollow>', 'max-snippet:0, noindex')).toBe(true);
  expect(blocksGoogle('<meta name=googlebot-news content=none>', 'noindexifembedded')).toBe(false);
  expect(blocksGoogle('', 'bingbot: nofollow, noindex')).toBe(false);
  expect(blocksGoogle('', 'bingbot: nofollow, max-snippet:0, none, googlebot: index')).toBe(false);
  expect(blocksGoogle('', 'bingbot: noindex, Googlebot: follow, noindex')).toBe(true);
  expect(blocksGoogle('', 'max-image-preview: none, follow')).toBe(false);
  expect(blocksGoogle('', 'bingbot: index, *: none')).toBe(true);
});

test('finds the complete canonical link in either attribute order', () => {
  expect(canonicalHref('<link rel="stylesheet" href="/a"><link rel="canonical" href="/b">')).toBe(
    '/b',
  );
  expect(canonicalHref("<LINK\nHREF = '/c' REL = 'canonical' />")).toBe('/c');
});

test('skips missing and empty URLs before an unquoted canonical link', () => {
  const links = '<link rel=canonical><link rel="canonical" href="  "><link href=/ok rel=canonical>';
  expect(canonicalHref(links)).toBe('/ok');
});

test('keeps quoted attribute values intact and ignores text that looks like attributes', () => {
  expect(canonicalHref('<link title="quoted > text" href="/a\'s" rel="alternate CANONICAL">')).toBe(
    "/a's",
  );
  expect(canonicalHref("<link rel='canonical' href='/a\"b'>")).toBe('/a"b');
  expect(canonicalHref('<link title=" rel=canonical href=/wrong" rel=alternate>')).toBeUndefined();
});

test('keeps the first href and rel even when the attribute names change case', () => {
  expect(canonicalHref('<link href=/first HREF=/second rel=canonical REL=alternate>')).toBe(
    '/first',
  );
  expect(canonicalHref('<link href=/wrong rel=alternate REL=canonical>')).toBeUndefined();
  expect(canonicalHref('<link href="" href=/wrong rel=canonical>')).toBeUndefined();
});

test('recognizes literal brackets in quoted text and apostrophes in bare values', () => {
  expect(canonicalHref('<link title="a < b > c" rel="canonical" href="/ok" />')).toBe('/ok');
  expect(canonicalHref("<link title=reader's rel=canonical href=/today>")).toBe('/today');
  expect(
    canonicalHref('<link title="a <link rel=canonical href=/wrong>" rel=alternate>'),
  ).toBeUndefined();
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
