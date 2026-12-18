import { vocabulary } from '@the40thieves/manifest/evidence';
import { publication } from '../../lib/publication.ts';

export async function getStaticPaths() {
  const { entries, evidence } = await publication();
  const routes = entries.map(({ slug }) => {
    const pages = evidence.filter((p) => p.id.split('/')[0] === slug);
    return { params: { slug }, props: { data: pages } };
  });
  const projects = routes.map(({ params, props }) => ({
    slug: params.slug,
    terms: vocabulary(props.data),
  }));
  return [...routes, { params: { slug: '_directory' }, props: { data: projects } }];
}
export function GET({ props }: { props: { data: unknown } }) {
  return Response.json(props.data);
}
