import { getCollection } from 'astro:content';

import { twinAt } from '../lib/all-twins.ts';
import { markdownResponse } from '../lib/twins.ts';

import type { APIContext } from 'astro';

/** `/<project>.md`: the Markdown twin of each product page (P3-S2). */
export async function getStaticPaths() {
  const entries = await getCollection('projects');
  return entries
    .filter((entry) => entry.data.listed && entry.data.hub)
    .map((entry) => ({ params: { slug: entry.data.slug } }));
}

export async function GET({ params }: APIContext): Promise<Response> {
  return markdownResponse(await twinAt('/' + String(params.slug) + '.md'));
}
