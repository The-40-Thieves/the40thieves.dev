import { getCollection } from 'astro:content';
import { docsHome } from '../lib/mintlify.ts';
import { catalog } from '../lib/catalog.ts';
import { designLibrary } from '../lib/design-library.ts';

export interface Destination {
  title: string;
  kind: string;
  href: string;
  text?: string;
}

export async function GET() {
  const summaries = new Map(
    (await getCollection('showcases')).map(({ data }) => [data.slug, data.summary]),
  );
  const posts = await getCollection('changelog');
  const { projects, other } = catalog((await getCollection('projects')).map((e) => e.data));
  const destinations: Destination[] = [
    ...projects.map((p) => ({
      title:
        (
          {
            'reliquary-tc': 'Reliquary-TC',
            'agent-graph': 'Agent Graph',
            caravanserai: 'Caravanserai',
          } as Record<string, string>
        )[p.slug] ?? p.name,
      href: p.listed ? '/' + p.slug + '/' : '/#project-' + p.slug,
      kind: p.listed ? 'Project' : 'In development',
      text: summaries.get(p.slug) ?? p.hub?.tagline ?? p.description ?? '',
    })),
    { title: 'All projects', href: '/#projects', kind: 'Home' },
    { title: 'Alexandria playground', href: '/alexandria/try/', kind: 'Search' },
    { title: 'Alexandria source directory', href: '/alexandria/sources/', kind: 'Reference' },
    { title: 'Design library', href: '/design/library/', kind: 'Reference' },
    { title: 'Changelog', href: '/changelog/', kind: 'Updates' },
    ...posts.map(({ data }) => ({
      title: data.title,
      text: data.summary,
      kind: data.category ?? 'Update',
      href: '/changelog/#' + data.slug,
    })),
    ...projects.flatMap((p) =>
      p.listed
        ? [
            { title: 'Install ' + p.name, href: '/' + p.slug + '/#install', kind: 'Setup' },
            ...(p.hub?.docs_url
              ? [{ title: p.name + ' documentation', href: p.hub.docs_url, kind: 'Docs' }]
              : []),
          ]
        : [],
    ),
    ...other.map((p) => ({
      title: p.name,
      href: p.url,
      kind: 'GitHub',
      text: p.description ?? '',
    })),
    ...designLibrary.items.map((item) => ({
      title: item.title,
      kind: 'Resource',
      href: '/design/library/?q=' + encodeURIComponent(item.title) + '#library-search',
      text: item.blurb ?? '',
    })),
  ];
  destinations.push({ title: 'All documentation', kind: 'Docs', href: docsHome });
  const known = new Set(destinations.map(({ href }) => href.replace(/\/$/, '')));
  for (const { data } of await getCollection('guides')) {
    if (known.has(data.href)) continue;
    const [slug] = data.id.split('/');
    const name =
      slug === 'agent-graph' ? 'Agent Graph' : slug === 'reliquary-tc' ? 'Reliquary-TC' : slug;
    destinations.push({
      title: data.id === slug ? name + ' documentation' : data.title,
      kind: 'Docs · ' + name,
      href: data.href,
      text: data.id.replace(/[/_-]/g, ' ') + ' ' + data.summary,
    });
  }
  return Response.json(destinations);
}
