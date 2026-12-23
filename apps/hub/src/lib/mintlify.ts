import type { ProjectEntry } from '@the40thieves/schemas';
import {
  catalogRevision,
  docsHome,
  guideRevision,
  listedGuides,
  toolCatalogId,
  type Guide,
  type PublishedGuide,
} from '@the40thieves/manifest/publication';
import { z } from 'zod';

export { docsHome, parseGuides } from '@the40thieves/manifest/publication';

const sha = z.string().regex(/^[a-f0-9]{64}$/);
export const snapshotSchema = z
  .object({
    version: z.literal(1),
    revision: sha,
    verifiedAt: z.iso.datetime(),
    stale: z.boolean(),
    pages: z.array(
      z
        .object({
          id: z.string().regex(/^[\w-]+(?:\/[\w-]+)*$/),
          title: z.string().min(1),
          href: z.string(),
          summary: z.string(),
          revision: sha,
          catalogNames: z.array(z.string().regex(/^[\w.-]+$/)).optional(),
          catalogBodyRevision: sha.optional(),
        })
        .refine(
          (p) =>
            p.href === docsHome + p.id &&
            (p.catalogNames === undefined
              ? p.catalogBodyRevision === undefined
              : p.id === toolCatalogId &&
                p.catalogBodyRevision !== undefined &&
                new Set(p.catalogNames).size === p.catalogNames.length &&
                catalogRevision(p.catalogBodyRevision, p.catalogNames) === p.revision),
        ),
    ),
  })
  .refine(
    (snapshot) =>
      snapshot.revision === guideRevision(snapshot.pages) &&
      new Set(snapshot.pages.map((p) => p.id)).size === snapshot.pages.length,
    'Inconsistent documentation snapshot',
  );
export type GuideSnapshot = z.infer<typeof snapshotSchema>;

/** Apply the current public catalog even when recovering an older snapshot. */
export function filterPublication(projects: ProjectEntry[], pages: PublishedGuide[]) {
  const listed = projects.filter((p) => p.listed);
  const guides = listedGuides(pages, new Set(listed.map((p) => p.slug)));
  const published = new Set(guides.map((g) => g.href));
  const docs = new URL(docsHome);
  function unavailable(link: string | null | undefined) {
    if (!link) return false;
    if (!URL.canParse(link)) return true;
    const url = new URL(link);
    if (url.hostname !== docs.hostname || url.pathname === '/') return false;
    const path = url.pathname.replace(/\/$/, '').replace(/\/index$/, '');
    return path !== '' && !published.has(docs.origin + path);
  }
  const entries = listed.map((p) => {
    // The same guide can be both the GitHub homepage and the explicit hub docs link.
    const homepage = unavailable(p.homepage) ? null : p.homepage;
    const hub = p.hub && unavailable(p.hub.docs_url) ? { ...p.hub, docs_url: undefined } : p.hub;
    return { ...p, homepage, hub };
  });
  return { entries, guides };
}

const featured: Record<string, string[]> = {
  'reliquary-tc': [
    'getting-started/install',
    'tools/tool-catalog',
    'configuration/config-reference',
  ],
  'aetheris-rs': ['ssd-writes', 'local-inference', 'telemetry'],
  'deepmind-math-ds': ['first-graph', 'verification', 'tools'],
  'suavecitos-soundboost-ai-toolkit': ['first-audit', 'cli', 'reaper'],
  'agent-graph': ['getting-started', 'file-history'],
  caravanserai: ['concepts', 'standalone', 'daemon'],
  'own-the-house': ['00-provision-oci', '01-lock-the-edge', '02-gateway'],
  codecalc: ['embedding', 'contract', 'deployment'],
  'alexandria-mcp': ['sources', 'cloudflare', 'answer-eval'],
  'audio-forge': ['architecture_and_engineering_guide'],
};

export function projectGuides(slug: string, pages: Guide[]) {
  const guides = new Map(pages.map((p) => [p.id, p]));
  const links: Pick<Guide, 'id' | 'title' | 'href'>[] = (featured[slug] ?? []).flatMap(
    (path) => guides.get(slug + '/' + path) ?? [],
  );
  // Keep the existing policy reference available even when the docs feed is down.
  if (slug === 'caravanserai' && !guides.has('caravanserai/standalone')) {
    links.push({
      id: 'caravanserai/standalone',
      title: 'Standalone policy',
      href: 'https://github.com/The-40-Thieves/caravanserai/blob/main/docs/standalone.mdx',
    });
  }
  return {
    overview: guides.get(slug),
    links,
  };
}
