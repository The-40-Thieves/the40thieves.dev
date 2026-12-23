import { createHash } from 'node:crypto';

export const docsHome = 'https://docs.the40thieves.dev/';
export const publicationUrl = 'https://the40thieves.dev/guide-index.json';

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

// Worker and build hosts may ship different ICU collation tables.
function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

interface Repository {
  url: string;
  head: { sha: string };
  description: string | null;
  homepage: string | null;
  topics: string[];
  release: {
    tag: string;
    published_at: string;
    body: string | null;
    name: string | null;
    prerelease: boolean;
  } | null;
}

// Match the two GitHub reads without hashing transient activity, build times or CI results.
// Native site deploys and generated organization README commits must not trigger another build.
export function repositoryRevision(entries: Repository[]) {
  return digest(
    JSON.stringify(
      entries
        .map((p) => {
          const infrastructure = /\/(?:\.github|the40thieves\.dev)$/i.test(p.url);
          // Only the community profile's administrative tags are excluded.
          // A website release is catalog content even though a push already deploys the site.
          const release = /\/\.github$/i.test(p.url) ? null : p.release;
          return [
            p.url,
            infrastructure ? null : p.head.sha,
            p.description,
            p.homepage || null,
            [...p.topics].sort(),
            release && [
              release.tag,
              release.published_at,
              release.name,
              release.body,
              release.prerelease,
            ],
          ];
        })
        .sort(([a], [b]) => compare(String(a), String(b))),
    ),
  );
}

export interface Guide {
  id: string;
  title: string;
  href: string;
  summary: string;
}

export const toolCatalogId = 'reliquary-tc/tools/tool-catalog';
export type PublishedGuide = Guide & {
  revision: string;
  catalogNames?: string[] | undefined;
  catalogBodyRevision?: string | undefined;
};

export function parseGuides(source: string): Guide[] {
  const pages = new Map<string, Guide>();
  for (const line of source.split(/\r\n?|\n/)) {
    const match = /^- \[(.+?)\]\(([^)]+)\)(?::\s*(.*))?$/.exec(line.trim());
    if (!match) continue;
    const [, label = '', link = '', summary = ''] = match;
    if (!link.startsWith(docsHome) || !label.trim()) continue;
    const path = link.slice(docsHome.length);
    if (!/^[\w-]+(?:\/[\w-]+)*\.md$/.test(path)) continue;
    const id = path.slice(0, -3).replace(/\/index$/, '');
    if (id === 'index' || pages.has(id)) continue;
    pages.set(id, { id, title: label.trim(), href: docsHome + id, summary });
  }
  return [...pages.values()];
}

export function sitemapIds(xml: string): Set<string> {
  const count = xml.match(/<url\b[^>]*>/g)?.length;
  if (
    !/<urlset\b[^>]*>/.test(xml) ||
    !xml.trimEnd().endsWith('</urlset>') ||
    !count ||
    count !== xml.match(/<\/url>/g)?.length ||
    count !== xml.match(/<loc>[^<]+<\/loc>/g)?.length
  )
    throw new Error('Incomplete documentation sitemap');
  const ids = new Set<string>();
  for (const [, location = ''] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    if (location === docsHome.slice(0, -1)) continue;
    if (!location.startsWith(docsHome)) throw new Error('Unexpected documentation host');
    const id = location
      .slice(docsHome.length)
      .replace(/\/$/, '')
      .replace(/\/index$/, '');
    if (id === '' || id === 'index') continue;
    if (!/^[\w-]+(?:\/[\w-]+)*$/.test(id)) throw new Error('Invalid documentation path');
    ids.add(id);
  }
  if (ids.size === 0) throw new Error('Empty documentation sitemap');
  return ids;
}

/** Compare the actual published pages, not just titles, deploy times or source branch tips. */
export function guideBodies(full: string) {
  const bodies = new Map<string, string>();
  const sections = full.replace(/\r\n?/g, '\n').split(/^# [^\n]+\nSource: /m);
  for (const section of sections.slice(1)) {
    const end = section.indexOf('\n');
    const url = section.slice(0, end).trim();
    if (end < 0 || !url.startsWith(docsHome)) throw new Error('Invalid guide source');
    const id = url.slice(docsHome.length).replace(/\/index$/, '');
    if (id === 'index') continue;
    const body = section.slice(end).trim();
    if (!body || bodies.has(id)) throw new Error('Missing or repeated guide body');
    bodies.set(id, body);
  }
  return bodies;
}

// Bind the derived names to this page without changing the v1 guide index
// format. Older readers discard the extra fields and still verify the index.
export function catalogRevision(bodyRevision: string, names: string[]) {
  return digest(JSON.stringify([bodyRevision, names]));
}

export function publishedGuides(
  index: string,
  full: string,
  sitemap: Set<string> | undefined,
): PublishedGuide[] {
  const pages = parseGuides(index);
  const bodies = guideBodies(full);
  if (!pages.length || pages.length !== bodies.size || (sitemap && pages.length !== sitemap.size))
    throw new Error('Documentation feeds have different page counts');
  return pages.map((page) => {
    const body = bodies.get(page.id);
    if (!body || (sitemap && !sitemap.has(page.id)))
      throw new Error('Documentation feeds disagree');
    const published = { ...page, revision: digest(body) };
    if (page.id !== toolCatalogId) return published;
    // Keep the inventory on its verified page so visibility filtering and
    // recovery remove or restore the catalog and its names together.
    const names = Array.from(
      body.matchAll(/^\|\s*\[?`([\w.-]+)`(?:\]|\s*\|)/gm),
      (m) => m[1],
    ).filter((name) => name !== undefined);
    const catalogNames = [...new Set(names)].sort(compare);
    return {
      ...page,
      catalogNames,
      catalogBodyRevision: published.revision,
      revision: catalogRevision(published.revision, catalogNames),
    };
  });
}

/** An agreeing feed pair can confirm removals during a sitemap outage.
 * Additions and edits always require all three sources. */
export function readPublication(
  map: PromiseSettledResult<Set<string>>,
  index: PromiseSettledResult<string>,
  full: PromiseSettledResult<string>,
) {
  const sitemap = map.status === 'fulfilled' ? map.value : undefined;
  try {
    if (index.status === 'rejected') throw index.reason;
    if (full.status === 'rejected') throw full.reason;
    const pages = publishedGuides(index.value, full.value, sitemap);
    if (map.status === 'rejected')
      return { visible: new Set(pages.map((page) => page.id)), error: map.reason as unknown };
    return { visible: map.value, pages };
  } catch (error) {
    return { visible: sitemap, error };
  }
}

export function guideRevision(pages: PublishedGuide[]) {
  return digest(
    JSON.stringify(
      pages
        .map((p) => [p.id, p.title, p.summary, p.revision] as const)
        .sort(([a], [b]) => compare(a, b)),
    ),
  );
}

export function listedGuides<T extends Guide>(pages: T[], slugs: Set<string>): T[] {
  return pages.filter((page) => slugs.has(page.id.split('/')[0] ?? ''));
}
