import { twinAt } from '../../lib/all-twins.ts';
import { markdownResponse } from '../../lib/twins.ts';
import { publication } from '../../lib/publication.ts';
export async function getStaticPaths() {
  const { entries } = await publication();
  return entries
    .filter((p) => p.listed && ['audio-forge', 'reliquary-tc'].includes(p.slug))
    .map((p) => ({ params: { slug: p.slug } }));
}
export async function GET({ params }: { params: { slug: string } }): Promise<Response> {
  return markdownResponse(await twinAt('/' + params.slug + '/try.md'));
}
