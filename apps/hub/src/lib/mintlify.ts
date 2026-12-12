import { z } from 'zod';

export const docsHome = 'https://docs.the40thieves.dev/';

export const guideSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  href: z.string().startsWith(docsHome),
});
type Guide = z.infer<typeof guideSchema>;

export function parseGuides(source: string): Guide[] {
  const pages = new Map<string, Guide>();
  for (const line of source.split(/\r?\n/)) {
    const match = /^- \[(.+?)\]\(([^)]+)\)(?::\s*(.*))?$/.exec(line.trim());
    if (!match) continue;
    const [, label, link, summary = ''] = match;
    if (!link.startsWith(docsHome) || !label.trim()) continue;
    const path = link.slice(docsHome.length);
    // Only accept Mintlify Markdown pages on our own host. Link to their HTML versions.
    if (!/^[\w-]+(?:\/[\w-]+)*\.md$/.test(path)) continue;
    const id = path.slice(0, -3).replace(/\/index$/, '');
    if (id === 'index' || pages.has(id)) continue;
    pages.set(id, { id, title: label.trim(), href: docsHome + id, summary });
  }
  return [...pages.values()];
}

const featured: Record<string, string[]> = {
  'reliquary-tc': [
    'getting-started/install',
    'tools/tool-catalog',
    'configuration/config-reference',
  ],
  'agent-graph': ['getting-started', 'file-history'],
  codecalc: ['embedding', 'contract', 'deployment'],
  'alexandria-mcp': ['sources', 'cloudflare', 'answer-eval'],
  'audio-forge': ['architecture_and_engineering_guide'],
};

export function projectGuides(slug: string, pages: Guide[]) {
  const guides = new Map(pages.map((p) => [p.id, p]));
  return {
    overview: guides.get(slug),
    links: (featured[slug] ?? []).flatMap((path) => guides.get(slug + '/' + path) ?? []),
  };
}
