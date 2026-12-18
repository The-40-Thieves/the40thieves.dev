import { getCollection } from 'astro:content';
import { docsHome } from '../lib/mintlify.ts';
import { catalog, projectName, projectSummary } from '../lib/catalog.ts';
import { designLibrary } from '../lib/design-library.ts';

export interface Destination {
  title: string;
  kind: string;
  href: string;
  text?: string;
  tasks?: string[];
  actions?: { label: string; href: string }[];
}

// Keep task vocabulary out of editorial descriptions and external metadata.
const tasks: Partial<Record<string, string[]>> = {
  'reliquary-tc': ['Share notes', 'Vault', 'Obsidian', 'Agent memory', 'Recall a decision'],
  'agent-graph': ['File history', 'Trace changes', 'Who edited a file'],
  caravanserai: ['Task board', 'Kanban', 'Assign a task'],
};

export async function GET() {
  const summaries = new Map(
    (await getCollection('showcases')).map(({ data }) => [data.slug, data.summary]),
  );
  const posts = await getCollection('changelog');
  const projects = catalog((await getCollection('projects')).map((e) => e.data));
  const destinations: Destination[] = [
    ...projects.map((p) => ({
      title: projectName(p),
      tasks: tasks[p.slug],
      actions: [
        ...(p.slug === 'reliquary-tc'
          ? [{ label: 'Recall a decision', href: '/reliquary-tc/#sample-vault-search' }]
          : []),
        ...(p.slug === 'caravanserai'
          ? [{ label: 'Open task board', href: '/caravanserai/#demo' }]
          : []),
        ...(p.slug === 'alexandria-mcp'
          ? [{ label: 'Run a search', href: '/alexandria/try/' }]
          : []),
        ...(['codecalc', 'agent-graph', 'audio-forge'].includes(p.slug)
          ? [{ label: 'Try the demo', href: '/' + p.slug + '/#demo' }]
          : []),
        ...(p.hub ? [{ label: 'Install', href: '/' + p.slug + '/#install' }] : []),
      ],
      href: '/' + p.slug + '/',
      kind: 'Project',
      text: summaries.get(p.slug) ?? projectSummary(p),
    })),
    { title: 'The 40 Thieves', href: '/', kind: 'Home' },
    { title: 'All projects', href: '/projects/', kind: 'Catalog' },
    {
      title: 'Project guide',
      href: '/projects/#guide',
      kind: 'Catalog',
      tasks: ['Compare projects', 'Find setup', 'Install by client'],
    },
    {
      title: 'Alexandria playground',
      href: '/alexandria/try/',
      kind: 'Search',
      tasks: ['Search papers', 'Try', 'Research', 'Find a paper'],
    },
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
      p.hub
        ? [
            { title: 'Install ' + p.name, href: '/' + p.slug + '/#install', kind: 'Setup' },
            ...(p.hub.docs_url
              ? [{ title: p.name + ' documentation', href: p.hub.docs_url, kind: 'Docs' }]
              : []),
          ]
        : [],
    ),
    ...designLibrary.items.map((item) => ({
      title: item.title,
      kind: 'Resource',
      href: '/design/library/?q=' + encodeURIComponent(item.title) + '#library-search',
      text: item.blurb ?? '',
    })),
  ];
  for (const project of destinations.slice(0, projects.length)) {
    for (const action of project.actions ?? []) {
      if (!destinations.some((item) => item.href === action.href))
        destinations.push({
          title: project.title + ' · ' + action.label,
          kind: 'Demo',
          href: action.href,
          tasks: ['Demo', action.label],
        });
    }
  }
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
