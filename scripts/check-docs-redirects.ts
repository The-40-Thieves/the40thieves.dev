import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const docs = 'https://docs.the40thieves.dev';
const [host = 'the40thieves.dev'] = process.argv.slice(2);
assert(
  process.argv.length <= 3 && /^(?:pr-\d+-preview\.)?the40thieves\.dev$/.test(host),
  'Use the40thieves.dev or a hub PR preview hostname.',
);
const guide = readFileSync(new URL('../docs/reliquary-handoff.md', import.meta.url), 'utf8');
const shortcuts = readFileSync(new URL('../apps/hub/public/_redirects', import.meta.url), 'utf8')
  .trim()
  .split(/\r?\n/);
const paths = new Map<string, string>();
for (const line of guide.split(/\r?\n/)) {
  const match = /^\|\s*`(\/[\w./-]*)`\s*\|\s*`(\/[\w./-]*)`\s*\|$/.exec(line);
  if (!match) continue;
  const [, source, target] = match;
  assert(source && target && !paths.has(source), line);
  paths.set(source, docs + target);
}
assert.equal(paths.size, 47, 'Expected 44 authored pages and three sitemap aliases');
const wildcard = shortcuts.findIndex((line) => line.startsWith('/reliquary-tc/docs/* '));
assert(wildcard >= 0, 'Missing /reliquary-tc/docs/* wildcard shortcut');
for (const path of ['/sitemap.xml', '/sitemap-index.xml', '/sitemap-0.xml']) {
  assert.equal(paths.get(path), docs + '/sitemap.xml');
  const index = shortcuts.indexOf(`/reliquary-tc/docs${path} ${docs}/sitemap.xml 301`);
  assert(index >= 0 && index < wildcard, `Missing explicit shortcut before wildcard for ${path}`);
}

function get(url: string) {
  return fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
}

async function check(path: string, destination: string) {
  const url = `https://${host}/reliquary-tc/docs${path}`;
  const response = await get(url);
  await response.body?.cancel();
  assert.equal(response.status, 301, url);
  assert.equal(response.headers.get('location'), destination, url);
  const page = await get(destination);
  assert.equal(page.status, 200, destination);
  const body = await page.text();
  if (destination === docs + '/sitemap.xml') {
    assert(body.includes(`<loc>${docs}/reliquary-tc</loc>`), 'Missing Reliquary URL in sitemap');
    return;
  }
  const link = body.match(/<link(?=\s)[^>]*?\srel\s*=\s*["']canonical["'][^>]*>/i)?.[0];
  assert.equal(link?.match(/\shref\s*=\s*["']([^"']+)/i)?.[1], destination, destination);
}

// Share one iterator to limit the number of simultaneous requests to the public sites.
const queue = paths.entries();
async function worker() {
  for (const [path, destination] of queue) {
    try {
      await check(path, destination);
    } catch (error) {
      console.error(path, error);
      process.exitCode = 1;
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
if (!process.exitCode)
  console.log(
    `Verified ${String(paths.size)} docs redirects on ${host}, including three sitemaps.`,
  );
