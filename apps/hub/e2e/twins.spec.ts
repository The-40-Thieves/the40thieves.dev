import { expect, test } from '@playwright/test';
import type { Manifest } from '@the40thieves/schemas';
import { reading } from '../src/lib/reading.ts';

test('the directory, first tasks and machine-readable summaries agree', async ({
  page,
  request,
}) => {
  const { projects } = (await (await request.get('/manifest.json')).json()) as Manifest;
  const search = (await (await request.get('/search.json')).json()) as {
    slug?: string;
    kind: string;
    text?: string;
  }[];
  const index = await (await request.get('/llms.txt')).text();
  await page.goto('/projects/');
  for (const p of projects.filter((p) => p.listed)) {
    expect(search.find((row) => row.kind === 'Project' && row.slug === p.slug)?.text, p.slug).toBe(
      p.tagline,
    );
    expect(index).toContain('/' + p.slug + '.md): ' + p.tagline);
    await expect(page.locator('[data-project="' + p.slug + '"] .summary')).toHaveText(p.tagline);
    const twin = await (await request.get('/' + p.slug + '.md')).text();
    expect(twin).toContain('> ' + p.tagline);
    const first = reading[p.slug];
    if (first) expect(twin).toContain(first.task);
  }
});

// P3-S2: wrangler dev serves `_headers` the way production does, so this is where the
// placeholder rule (`/:page/` to `</:page.md>`) and the `.md` content type are proven.
test('a Markdown twin is served as text/markdown with the static headers', async ({ request }) => {
  const response = await request.get('/codecalc.md');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('text/markdown; charset=utf-8');
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  expect((await response.text()).startsWith('# codecalc\n')).toBe(true);
});

test('every HTML page carries a Link header to its twin', async ({ request }) => {
  for (const [path, twin] of [
    ['/', '/index.md'],
    ['/projects/', '/projects.md'],
    ['/codecalc/', '/codecalc.md'],
    ['/changelog/', '/changelog.md'],
    ['/design/library/', '/design/library.md'],
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['link'], path).toBe(
      `<${twin}>; rel="alternate"; type="text/markdown"`,
    );
  }
});

test('public crawler policy allows training, search and retrieval', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.status()).toBe(200);
  const policy = await response.text();
  expect(policy).toMatch(/^User-agent: \*\s+Allow: \/\s*$/m);
  expect(policy).not.toMatch(/^Disallow:\s*\/$/im);
  expect(policy).toContain('Sitemap: https://the40thieves.dev/sitemap-index.xml');
  for (const path of ['/robots.txt', '/', '/index.md', '/llms.txt', '/manifest.json']) {
    const page = await request.get(path);
    expect(page.status(), path).toBe(200);
    expect(page.headers()['content-signal'], path).toBe('ai-train=yes, search=yes, ai-input=yes');
  }
});

test('AGENTS.md and llms-full.txt are served as text', async ({ request }) => {
  const agents = await request.get('/AGENTS.md');
  expect(agents.status()).toBe(200);
  expect(agents.headers()['content-type']).toBe('text/markdown; charset=utf-8');
  const guide = await agents.text();
  expect(guide.startsWith('# AGENTS.md\n')).toBe(true);
  expect(guide).toContain('welcomes search indexing, AI retrieval and model training');
  const full = await request.get('/llms-full.txt');
  expect(full.status()).toBe(200);
  expect(full.headers()['content-type']).toContain('text/plain');
  expect((await full.text()).startsWith('# The 40 Thieves: full content\n')).toBe(true);
});
