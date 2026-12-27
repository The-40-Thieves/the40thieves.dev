import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { svgViolations } from '../src/lib/og-cards.ts';
import { activeTrialTokens } from '../src/lib/origin-trials.ts';

// The Cloudflare adapter writes the deployable site to dist/client (dist/server stays empty
// while every page is prerendered).
const dist = 'dist/client';
const products = ['reliquary-tc', 'agent-graph', 'alexandria-mcp', 'audio-forge', 'codecalc'];
const html = () => readFileSync(`${dist}/index.html`, 'utf8');

test('built home page carries a hashed CSP meta and no unsafe-inline script-src', () => {
  const meta = /<meta http-equiv="content-security-policy" content="([^"]+)"/i.exec(html())?.[1];
  expect(meta).toBeDefined();
  expect(meta).not.toContain("'unsafe-inline'");
  expect(meta).toContain("default-src 'self'");
  expect(meta).toContain("object-src 'none'");
});

test('home links to a separate project catalog and carries the hub copy', () => {
  const page = html();
  const description = /<meta name="description" content="([^"]+)"/.exec(page)?.[1];
  expect(description).toBeTruthy();
  expect(page).toContain(`property="og:description" content="${description ?? ''}"`);
  if (process.env.HUB_SANITY_FIXTURE) {
    const fixture = JSON.parse(readFileSync(process.env.HUB_SANITY_FIXTURE, 'utf8')) as {
      hubHome: { seo?: { description?: string } }[];
    };
    expect(description).toBe(
      fixture.hubHome.at(0)?.seo?.description ??
        'I build open-source tools for working with AI agents, from shared notes to file history and task boards.',
    );
  }
  expect(page).toContain('href="/projects/"');
  const catalog = readFileSync(`${dist}/projects/index.html`, 'utf8');
  expect(catalog).toContain('href="/projects.md"');
  for (const name of products) {
    expect(catalog).toContain(`href="/${name}/"`);
  }
});

test('only directories and project landing pages load the heading transition', () => {
  const marker = 'the40thieves.project-transition';
  expect(html()).toContain(marker);
  for (const route of ['projects', ...products]) {
    expect(readFileSync(`${dist}/${route}/index.html`, 'utf8'), route).toContain(marker);
  }
  for (const route of ['alexandria/try', 'tools', 'codecalc/try', 'reliquary-tc/benchmarks']) {
    expect(readFileSync(`${dist}/${route}/index.html`, 'utf8'), route).not.toContain(marker);
  }
});

test('build ships 404.html, _headers and the well-known files', () => {
  for (const file of [
    '404.html',
    '_headers',
    '.well-known/security.txt',
    '.well-known/ard.json',
    '.well-known/ai-catalog.json',
    'robots.txt',
    'llms.txt',
    'schemas/hub.json',
    'schemas/sources.json',
    'alexandria/sources/index.html',
    'alexandria/sources.md',
    'alexandria/sources.json',
    'alexandria/try/index.html',
    'alexandria/try.md',
    'codecalc/try/index.html',
    'codecalc/try.md',
    'alexandria/try/manifest.webmanifest',
    'schemas/design-library.json',
    'design/library/index.html',
    'design/library.md',
    'design/library.json',
  ]) {
    expect(existsSync(`${dist}/${file}`), file).toBe(true);
  }
});

test('build ships no source map anywhere under dist and the Worker never uploads them', () => {
  // P2-12 source-map leak gate: maps go to Sentry from the deploy job and are deleted there;
  // nothing under dist/ may carry one, and wrangler must not upload maps to Cloudflare either.
  const maps: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.map')) maps.push(path);
    }
  };
  walk('dist');
  expect(maps).toEqual([]);
  // The adapter copies wrangler.jsonc into the deploy config wrangler reads; both must say no.
  const deployConfig = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8')) as {
    upload_source_maps?: boolean;
  };
  expect(deployConfig.upload_source_maps).toBe(false);
  expect(readFileSync('wrangler.jsonc', 'utf8')).toMatch(/"upload_source_maps":\s*false/);
});

test('build serves only dist/client and keeps the generated wrangler.json out of it', () => {
  // With the on-demand /healthz route the adapter writes its deploy config next to the server
  // bundle (dist/server), pointing the assets binding back at dist/client, so nothing from the
  // server build (chunks, maps, config) is ever an asset.
  const config = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8')) as {
    main?: string;
    assets?: { directory?: string };
    vars?: Record<string, string>;
  };
  expect(config.assets?.directory).toBe('../client');
  expect(config.vars?.['SENTRY_DSN']).toMatch(
    /^https:\/\/[0-9a-f]+@o\d+\.ingest\.us\.sentry\.io\/\d+$/,
  );
  expect(existsSync(`${dist}/wrangler.json`)).toBe(false);
  expect(readFileSync(`${dist}/.assetsignore`, 'utf8')).toContain('wrangler.json');
});

test('build emits a product page per listed project with JSON-LD SoftwareSourceCode', () => {
  for (const slug of products) {
    expect(existsSync(`${dist}/${slug}/index.html`), slug).toBe(true);
  }
  const page = readFileSync(`${dist}/codecalc/index.html`, 'utf8');
  const ld = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(page)?.[1];
  expect(ld).toBeDefined();
  const data = JSON.parse(ld ?? '{}') as { '@type'?: string; codeRepository?: string };
  expect(data['@type']).toBe('SoftwareSourceCode');
  expect(data.codeRepository).toBe('https://github.com/The-40-Thieves/codecalc');
  expect(page).toContain('claude mcp add codecalc');
  expect(page).toContain('data-copy');
});

test('the CSP allows this Cloudinary cloud and every built image comes from it or the site', () => {
  // CI builds against the live dataset, which may hold no spotlight or figure at all, so this
  // pins the invariant rather than the fixture: whatever images the pages carry, none loads from
  // anywhere else (the fixture build exercises the hero and figure markup locally).
  const meta = /<meta http-equiv="content-security-policy" content="([^"]+)"/i.exec(html())?.[1];
  expect(meta).toMatch(/img-src [^;]*https:\/\/res\.cloudinary\.com\/dlju18kt4\//);
  for (const page of ['index.html', 'changelog/index.html']) {
    const markup = readFileSync(`${dist}/${page}`, 'utf8');
    for (const [, src] of markup.matchAll(/<img[^>]+src="([^"]+)"/g)) {
      expect(src, page).toMatch(
        /^(?:\/|https:\/\/res\.cloudinary\.com\/dlju18kt4\/image\/upload\/)/,
      );
    }
    for (const img of markup.match(/<img[^>]*>/g) ?? []) {
      expect(img, page).toMatch(/ alt="[^"]+"/);
    }
  }
});

test('build emits the changelog page, linked from the home page and llms.txt', () => {
  const page = readFileSync(`${dist}/changelog/index.html`, 'utf8');
  expect(page).toContain('<h1');
  expect(page).toContain('Changelog');
  expect(html()).toContain('href="/changelog/"');
  expect(readFileSync(`${dist}/llms.txt`, 'utf8')).toContain('/changelog/');
});

test('listed projects advertise a release feed scoped to their own latest release', () => {
  const manifest = JSON.parse(readFileSync(dist + '/manifest.json', 'utf8')) as {
    projects: { slug: string; listed: boolean; release: { url: string } | null }[];
  };
  for (const { slug, listed, release } of manifest.projects) {
    const path = '/' + slug + '/releases.xml';
    expect(existsSync(dist + path), slug).toBe(listed);
    if (!listed) continue;
    const feed = readFileSync(dist + path, 'utf8');
    expect(feed).toContain('<link>https://the40thieves.dev/' + slug + '/</link>');
    expect(feed.match(/<item>/g) ?? []).toHaveLength(release ? 1 : 0);
    if (release) expect(feed).toContain('<link>' + release.url + '</link>');
    const page = readFileSync(dist + '/' + slug + '/index.html', 'utf8');
    expect(page).toContain('href="' + path + '"');
    expect(page).toContain('Release RSS');
    expect(readFileSync(dist + '/' + slug + '.md', 'utf8')).toContain(
      'https://the40thieves.dev' + path,
    );
  }
});

test('Summit previews supply local JPEGs when there is no editorial image', () => {
  for (const [path, file] of [
    ['', 'home'],
    ['projects/', 'projects'],
    ['tools/', 'tools'],
    ['scoop-bucket/', 'scoop-bucket'],
    ['reliquary-tc/benchmarks/', 'reliquary-benchmarks'],
    ['alexandria-mcp/benchmarks/', 'alexandria-benchmarks'],
  ] as const) {
    const page = readFileSync(dist + '/' + path + 'index.html', 'utf8');
    const src = '/og/summit/' + file + '.jpg';
    const url = /property="og:image" content="([^"]+)"/.exec(page)?.[1];
    expect(url, path).toBeTruthy();
    if (!url?.startsWith('https://res.cloudinary.com/'))
      expect(url).toBe('https://the40thieves.dev' + src);
    expect(page).toContain('name="twitter:image" content="' + String(url) + '"');
    expect(readFileSync(dist + src).readUInt16BE(0)).toBe(0xffd8);
  }
});

test('build emits the sitemap, the releases feed and a generated llms.txt', () => {
  expect(existsSync(`${dist}/sitemap-index.xml`)).toBe(true);
  const feed = readFileSync(`${dist}/releases.xml`, 'utf8');
  expect(feed).toContain('<rss');
  expect(feed).toContain('codecalc');
  const llms = readFileSync(`${dist}/llms.txt`, 'utf8');
  for (const name of products) {
    expect(llms).toContain(`- [${name}](https://the40thieves.dev/${name}.md)`);
  }
  expect(llms).toContain('/manifest.json');
  expect(llms).toContain('https://the40thieves.dev/llms-full.txt');
  expect(llms).toContain('https://the40thieves.dev/AGENTS.md');
});

test('build emits a Markdown twin per page, the agent files and JSON-LD on every page (P3-S2)', () => {
  for (const file of [
    'index.md',
    '404.md',
    'changelog.md',
    'reliquary-tc.md',
    'agent-graph.md',
    'codecalc.md',
    'alexandria-mcp.md',
    'audio-forge.md',
    'llms-full.txt',
    'AGENTS.md',
  ]) {
    expect(existsSync(`${dist}/${file}`), file).toBe(true);
  }
  expect(readFileSync(`${dist}/codecalc.md`, 'utf8').startsWith('# codecalc\n')).toBe(true);
  for (const [page, type] of [
    ['index.html', 'WebSite'],
    ['changelog/index.html', 'Blog'],
    ['404.html', 'WebPage'],
    ['codecalc/index.html', 'SoftwareSourceCode'],
  ]) {
    const markup = readFileSync(`${dist}/${page}`, 'utf8');
    const ld = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(markup)?.[1];
    expect(ld, page).toBeDefined();
    expect((JSON.parse(ld ?? '{}') as { '@type'?: string })['@type'], page).toBe(type);
  }
  expect(html()).toMatch(/<link rel="alternate" type="text\/markdown" href="\/index\.md"\s*\/?>/);
  const headers = readFileSync(`${dist}/_headers`, 'utf8');
  expect(headers).toContain('/*.md\n  Content-Type: text/markdown; charset=utf-8');
  expect(headers).toContain('/:page/\n  Link: </:page.md>; rel="alternate"; type="text/markdown"');
});

test('pages print only live Origin Trial tokens and the WebMCP module is a lazy chunk (P3-S4)', () => {
  const committed = (
    JSON.parse(readFileSync('../../security/origin-trials.json', 'utf8')) as {
      tokens: { token: string }[];
    }
  ).tokens.map((entry) => entry.token);
  const live = activeTrialTokens(committed, Date.now());
  for (const file of ['index.html', 'codecalc/index.html', '404.html']) {
    const page = readFileSync(`${dist}/${file}`, 'utf8');
    const printed = [...page.matchAll(/<meta http-equiv="origin-trial" content="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(printed, file).toEqual(live);
  }
  // The registration module (the only code that names the annotations) is in exactly one chunk,
  // and no page loads that chunk eagerly: a browser without WebMCP never fetches it.
  const chunks = readdirSync(`${dist}/_astro`).filter((name) => name.endsWith('.js'));
  const lazy = chunks.filter((name) =>
    readFileSync(`${dist}/_astro/${name}`, 'utf8').includes('untrustedContentHint'),
  );
  expect(lazy).toHaveLength(1);
  const [chunk = ''] = lazy;
  const page = html();
  expect(page).not.toContain('untrustedContentHint');
  expect(page).not.toMatch(new RegExp(`<script[^>]+src="[^"]*${chunk.replace(/\./g, '\\.')}"`));
  expect(page).not.toMatch(new RegExp(`<link[^>]+href="[^"]*${chunk.replace(/\./g, '\\.')}"`));
});

test('build ships the org banner and one card per listed project, all self-contained SVG', () => {
  // P2-10: the org README embeds these through Camo, so nothing in them may reach out.
  expect(existsSync(`${dist}/og/banner.svg`)).toBe(true);
  for (const name of products) {
    expect(existsSync(`${dist}/og/card/${name}.svg`), name).toBe(true);
  }
  const svgs = readdirSync(`${dist}/og/card`).map((f) => `${dist}/og/card/${f}`);
  for (const file of [`${dist}/og/banner.svg`, ...svgs]) {
    const svg = readFileSync(file, 'utf8');
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svgViolations(svg), file).toEqual([]);
  }
  // Camo and the browser must revalidate: the headers file scopes no-cache to /og/*.
  expect(readFileSync(`${dist}/_headers`, 'utf8')).toContain('/og/*\n  Cache-Control: no-cache');
});

test('a project with docs published elsewhere links there, not to a hub docs path (P2-07)', () => {
  const manifest = JSON.parse(readFileSync(`${dist}/manifest.json`, 'utf8')) as {
    projects: { slug: string; docs: string | null }[];
  };
  for (const slug of ['codecalc', 'alexandria-mcp', 'audio-forge', 'reliquary-tc']) {
    const docs = `https://docs.the40thieves.dev/${slug}`;
    const page = readFileSync(`${dist}/${slug}/index.html`, 'utf8');
    expect(page, slug).toContain(`href="${docs}"`);
    expect(page, slug).not.toContain(`href="/${slug}/docs/"`);
    expect(page, slug).toContain(`https://github.com/The-40-Thieves/${slug}/tree/main/docs`);
    expect(manifest.projects.find((p) => p.slug === slug)?.docs, slug).toBe(docs);
  }
});

test('every on-demand route is listed in assets.run_worker_first', () => {
  // An array there is the whole list of paths that reach the Worker (wrangler.jsonc): an
  // on-demand route it leaves out answers the 404 page in production.
  const config = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8')) as {
    assets?: { run_worker_first?: string[] };
  };
  const listed = config.assets?.run_worker_first ?? [];
  const onDemand: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (/export const prerender = false/.test(readFileSync(path, 'utf8')))
        onDemand.push(path.replace(/^src\/pages/, '').replace(/(\/index)?\.[a-z]+$/, ''));
    }
  };
  walk('src/pages');
  expect(onDemand.sort()).toEqual([
    '/activity.json',
    '/csp-report',
    '/healthz',
    '/stacks.json',
    '/subscription',
  ]);
  for (const route of onDemand) expect(listed).toContain(route);
  // The kill switch gate (P4-S5) needs the try page, with and without its trailing slash.
  expect(listed).toContain('/alexandria/try');
  expect(listed).toContain('/alexandria/try/*');
});

test('every listed repository connects both directories, its project page and Markdown', () => {
  const manifest = JSON.parse(readFileSync(dist + '/manifest.json', 'utf8')) as {
    projects: { slug: string; page: string; repo: string; listed: boolean }[];
  };
  const home = html();
  const directory = readFileSync(dist + '/projects/index.html', 'utf8');
  const listed = manifest.projects.filter((p) => p.listed);
  expect(listed.length).toBeGreaterThan(0);
  for (const { slug, page, repo } of listed) {
    expect(home).toContain('href="' + page + '"');
    expect(directory).toContain('href="' + page + '"');
    const detail = readFileSync(dist + page + 'index.html', 'utf8');
    const md = readFileSync(dist + '/' + slug + '.md', 'utf8');
    const ld = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(detail)?.[1];
    expect(JSON.parse(ld ?? '{}')).toMatchObject({
      codeRepository: repo,
      '@type': 'SoftwareSourceCode',
    });
    expect(detail).toContain('href="' + repo + '"');
    expect(md).toContain('- Repository: ' + repo);
    expect(md).not.toContain('- Homepage: https://the40thieves.dev' + page);
    for (const path of ['/commits', '/pulls', '/graphs/contributors']) {
      expect(detail).toContain('href="' + repo + path + '"');
      expect(md).toContain(repo + path);
    }
    const commits = Array.from(
      md.matchAll(/· (https:\/\/github\.com\/[^\s]+\/commit\/[a-f0-9]{40})/g),
    );
    expect(commits.length > 0).toBe(detail.includes('aria-label="Recent commits"'));
    expect(commits.length).toBeLessThanOrEqual(3);
    for (const [, url] of commits) {
      expect(url.startsWith(repo + '/commit/')).toBe(true);
      expect(detail).toContain('href="' + url + '"');
    }
  }
});
