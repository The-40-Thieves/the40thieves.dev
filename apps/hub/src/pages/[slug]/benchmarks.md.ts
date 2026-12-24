import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';
import { reports } from '../../lib/benchmarks.ts';
import { twinAt } from '../../lib/all-twins.ts';
import { markdownResponse } from '../../lib/twins.ts';

export async function getStaticPaths() {
  return reports((await getCollection('projects')).map((e) => e.data)).map(({ slug }) => ({
    params: { slug },
  }));
}
export async function GET({ params }: APIContext): Promise<Response> {
  return markdownResponse(await twinAt('/' + String(params.slug) + '/benchmarks.md'));
}
