import { readFile } from 'node:fs/promises';
import {
  digest,
  docsHome,
  guideRevision,
  parseGuides,
  publishedGuides,
  publicationUrl,
  readPublication,
  sitemapIds,
} from '@the40thieves/manifest/publication';
import { snapshotSchema, type GuideSnapshot } from '../lib/mintlify.ts';
import { verifiedExcerpts } from '../lib/excerpts.ts';
import type { EvidencePage } from '@the40thieves/manifest/evidence';

export async function readIndex(url: string) {
  const request = async (signal: AbortSignal) => {
    const response = await fetch(url, { signal, redirect: 'error' });
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    return response.text();
  };

  // A cold index can time out during CI. Retry that same revision once,
  // including timeouts while reading the body, with a fresh deadline.
  const deadline = () => AbortSignal.timeout(8000);
  const signal = deadline();
  try {
    return await request(signal);
  } catch (error) {
    if (!signal.aborted) throw error;
    return request(deadline());
  }
}

export async function mintlifyLoader() {
  return [{ id: 'published', ...(await loadSnapshot()) }];
}

export async function loadSnapshot(
  now = new Date(),
): Promise<GuideSnapshot & { evidence?: EvidencePage[] }> {
  const fixture =
    process.env.HUB_DOCS_FIXTURE ??
    (process.env.HUB_GITHUB_FIXTURE
      ? new URL('../../tests/fixtures/mintlify.txt', import.meta.url)
      : undefined);
  if (fixture) {
    const source = await readFile(fixture, 'utf8');
    const file = process.env.HUB_DOCS_FULL_FIXTURE;
    if (file) {
      const full = await readFile(file, 'utf8');
      const pages = publishedGuides(source, full, undefined);
      return {
        version: 1,
        pages,
        verifiedAt: now.toISOString(),
        stale: false,
        revision: guideRevision(pages),
        evidence: verifiedExcerpts(pages, full),
      };
    }
    const pages = parseGuides(source).map((p) => ({
      ...p,
      // Offline fixtures contain only index metadata, without the published body feed.
      revision: digest(JSON.stringify(p)),
    }));
    return {
      version: 1,
      pages,
      verifiedAt: now.toISOString(),
      stale: false,
      revision: guideRevision(pages),
    };
  }
  const run = process.env.GITHUB_RUN_ID;
  const suffix = run ? '?build=' + run + '-' + (process.env.GITHUB_RUN_ATTEMPT ?? '1') : '';
  // The sitemap remains independent evidence of withdrawal during an index outage.
  const [map, index, full] = await Promise.allSettled([
    readIndex(docsHome + 'sitemap.xml' + suffix).then(sitemapIds),
    readIndex(docsHome + 'llms.txt' + suffix),
    readIndex(docsHome + 'llms-full.txt' + suffix),
  ]);
  const { pages, visible, error } = readPublication(map, index, full);
  if (pages && full.status === 'fulfilled') {
    return {
      evidence: verifiedExcerpts(pages, full.value),
      version: 1,
      pages,
      verifiedAt: now.toISOString(),
      stale: false,
      revision: guideRevision(pages),
    };
  } else {
    console.warn(
      'Mintlify feeds unavailable or not yet consistent. Using the last verified public index.',
      error,
    );
    // Read only the production artifact, never a PR snapshot. If neither source is
    // usable, refuse to overwrite a working deployment with an empty index.
    const previous = snapshotSchema.parse(
      JSON.parse(await readIndex(publicationUrl + suffix)) as unknown,
    );
    const retained = visible ? previous.pages.filter((p) => visible.has(p.id)) : previous.pages;
    console.warn('Retained guides:', retained.length, 'last verified:', previous.verifiedAt);
    return { ...previous, pages: retained, stale: true, revision: guideRevision(retained) };
  }
}
