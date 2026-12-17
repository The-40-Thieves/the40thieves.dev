import type { ProjectEntry } from '@the40thieves/schemas';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

import { identity } from '../../../lib/identity.ts';
import { projectSummary } from '../../../lib/catalog.ts';
import { cardSvg } from '../../../lib/og-cards.ts';

/** One org README card per listed project (P2-10), prerendered to dist/og/card/<slug>.svg. */
export async function getStaticPaths() {
  const entries = await getCollection('projects');
  return entries
    .filter((entry) => entry.data.listed)
    .map((entry) => ({ params: { slug: entry.data.slug }, props: { project: entry.data } }));
}

export const GET: APIRoute<{ project: ProjectEntry }> = ({ props }) => {
  const { project } = props;
  const hub = project.hub;
  const card = identity(project.slug, project.name, projectSummary(project));
  const svg = cardSvg({
    name: card.name,
    slug: project.slug,
    tagline: card.summary,
    claim: hub?.claim ?? null,
    release: project.release
      ? { tag: project.release.tag, published_at: project.release.published_at }
      : null,
  });
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml; charset=utf-8' } });
};
