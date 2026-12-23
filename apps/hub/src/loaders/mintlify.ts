import { readFile, writeFile } from 'node:fs/promises';
import {
  digest,
  docsHome,
  guideRevision,
  guideBodies,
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
  const deadline = () =>
    AbortSignal.timeout(url.startsWith(docsHome + 'llms-full.txt') ? 30000 : 8000);
  const signal = deadline();
  try {
    return await request(signal);
  } catch (error) {
    if (!signal.aborted) throw error;
    return request(deadline());
  }
}

// Read identifiers only from the same verified Mintlify feed as the guides.
export function catalogTools(full: string) {
  const body = guideBodies(full).get('reliquary-tc/tools/tool-catalog');
  if (!body) return {};
  const catalogNames = Array.from(body.matchAll(/^\|\s*\[?`([\w-]+)`(?:\]|\s*\|)/gm), (m) => m[1]);
  return { catalogNames };
}

export async function mintlifyLoader() {
  return [{ id: 'published', ...(await loadSnapshot()) }];
}

export async function loadSnapshot(
  now = new Date(),
): Promise<GuideSnapshot & { evidence?: EvidencePage[]; catalogNames?: string[] }> {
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
        ...catalogTools(full),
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
    const snapshot: GuideSnapshot = {
      version: 1,
      stale: false,
      revision: guideRevision(pages),
      verifiedAt: now.toISOString(),
      pages,
    };
    const receipt = process.env.HUB_VERIFIED_GUIDES;
    if (receipt) {
      // Only the successful live comparison emits this private runner artifact.
      await writeFile(receipt, JSON.stringify(snapshot)).catch(() => {
        console.warn('Could not stage the verified guide receipt');
      });
    }
    return {
      ...snapshot,
      ...catalogTools(full.value),
      evidence: verifiedExcerpts(pages, full.value),
    };
  } else {
    console.warn(
      'Mintlify feeds unavailable or not yet consistent. Using the last verified public index.',
      error,
    );
    const previous = await recoverySnapshot(suffix, visible);
    const retained = visible ? previous.pages.filter((p) => visible.has(p.id)) : previous.pages;
    console.warn('Retained guides:', retained.length, 'last verified:', previous.verifiedAt);
    return { ...previous, pages: retained, stale: true, revision: guideRevision(retained) };
  }
}

async function recoverySnapshot(
  suffix: string,
  visible: Set<string> | undefined,
): Promise<GuideSnapshot> {
  // Only the production job stages this file. A database outage must not prevent
  // normal builds or disable the public fallback used by previews.
  const path = process.env.HUB_NEON_RECOVERY;
  let backup: GuideSnapshot | undefined;
  if (path) {
    try {
      backup = snapshotSchema.parse(JSON.parse(await readFile(path, 'utf8')) as unknown);
    } catch {
      console.warn('No valid Neon recovery snapshot available');
    }
  }
  let live: GuideSnapshot;
  try {
    live = snapshotSchema.parse(JSON.parse(await readIndex(publicationUrl + suffix)) as unknown);
  } catch (error) {
    // Without a public index we need a current sitemap or an agreeing feed pair
    // to constrain recovery. Otherwise leave the existing deployment in place.
    if (backup && visible) return backup;
    throw error;
  }
  if (!backup || Date.parse(live.verifiedAt) > Date.parse(backup.verifiedAt)) return live;
  // A more recent outage build can withdraw guides without advancing verifiedAt.
  // Never restore a withdrawn page on the strength of the database copy alone.
  const allowed = new Set(live.pages.map((p) => p.id));
  return { ...backup, pages: backup.pages.filter((p) => allowed.has(p.id)) };
}
