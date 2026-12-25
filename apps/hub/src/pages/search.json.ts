import { reports } from '../lib/benchmarks.ts';
import { getCollection } from 'astro:content';
import { publishedDocs } from '@the40thieves/manifest';
import { projectTasks } from '@the40thieves/manifest/project-lookup';
import { publication } from '../lib/publication.ts';
import { docsHome } from '../lib/mintlify.ts';
import { catalog, projectName, projectSummary } from '../lib/catalog.ts';
import { designLibrary } from '../lib/design-library.ts';

export interface Destination {
  title: string;
  kind: string;
  href: string;
  text?: string;
  revision?: string;
  claim?: string;
  tasks?: string[];
  slug?: string;
  suggest?: boolean;
  actions?: { label: string; href: string }[];
}

export async function GET() {
  const summaries = new Map(
    (await getCollection('showcases')).map(({ data }) => [data.slug, data.summary]),
  );
  const posts = await getCollection('changelog');
  const { entries, guides } = await publication();
  const projects = catalog(entries);
  const guideUrls = new Set(guides.map((guide) => guide.href.replace(/\/$/, '')));
  const destinations: Destination[] = [
    ...projects.map((p) => ({
      title: projectName(p),
      slug: p.slug,
      tasks: projectTasks(p.slug),
      // Keep the initial suggestion row compact as the searchable vocabulary grows.
      suggest: ['agent-graph', 'caravanserai', 'reliquary-tc'].includes(p.slug),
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
        ...(p.slug === 'codecalc' ? [{ label: 'Run code', href: '/codecalc/try/' }] : []),
        ...(['agent-graph', 'audio-forge'].includes(p.slug)
          ? [{ label: 'Try the demo', href: '/' + p.slug + '/#demo' }]
          : []),
        ...(p.hub ? [{ label: 'Install', href: '/' + p.slug + '/#install' }] : []),
      ],
      href: '/' + p.slug + '/',
      kind: 'Project',
      text: summaries.get(p.slug) ?? projectSummary(p),
      ...(p.hub && { claim: p.hub.claim.text }),
    })),
    { title: 'The 40 Thieves', href: '/', kind: 'Home' },
    { title: 'All projects', href: '/projects/', kind: 'Catalog' },
    {
      title: 'Tool Atlas',
      href: '/tools/',
      kind: 'Catalog',
      tasks: [
        'MCP servers',
        'Stack Builder',
        'Build a stack',
        'Configure .mcp.json',
        'Cursor',
        'VS Code',
        'Claude Code',
      ],
    },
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
    ...projects
      .filter((p) => ['reliquary-tc', 'audio-forge'].includes(p.slug))
      .map((p) => ({
        title: projectName(p) + ' playground',
        href: '/' + p.slug + '/try/',
        kind: 'Project',
        tasks:
          p.slug === 'audio-forge'
            ? ['Master a clip', 'Local audio']
            : ['Search sample vault', 'Index notes'],
      })),
    ...reports(projects).map(({ report, path }) => ({
      title: report.name + ' benchmarks',
      kind: 'Reference',
      href: path,
      text: report.summary,
    })),
    { title: 'Alexandria source directory', href: '/alexandria/sources/', kind: 'Reference' },
    {
      title: 'CodeCalc playground',
      href: '/codecalc/try/',
      kind: 'Project',
      tasks: ['Run Python', 'Run R', 'WebAssembly', 'WAT', '16-bit calculator', 'Share code'],
    },
    { title: 'Design library', href: '/design/library/', kind: 'Reference' },
    { title: 'Changelog', href: '/changelog/', kind: 'Updates' },
    ...posts.map(({ data }) => ({
      title: data.title,
      text: data.summary,
      kind: data.category ?? 'Update',
      href: '/changelog/#' + data.slug,
    })),
    ...projects.flatMap((p) => {
      const docs = publishedDocs(p, __BUILD_INFO__.site, guides.find((g) => g.id === p.slug)?.href);
      // Prefer the searchable guide summary below when the index has this URL.
      return [
        ...(p.hub
          ? [{ title: 'Install ' + p.name, href: '/' + p.slug + '/#install', kind: 'Setup' }]
          : []),
        ...(docs && !guideUrls.has(docs.replace(/\/$/, ''))
          ? [{ title: p.name + ' documentation', href: docs, kind: 'Docs' }]
          : []),
      ];
    }),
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
  for (const data of guides) {
    const canonical = data.href.replace(/\/$/, '');
    if (known.has(canonical)) continue;
    known.add(canonical);
    const [slug] = data.id.split('/');
    const name =
      slug === 'agent-graph' ? 'Agent Graph' : slug === 'reliquary-tc' ? 'Reliquary-TC' : slug;
    destinations.push({
      title: data.id === slug ? name + ' documentation' : data.title,
      kind: 'Docs · ' + name,
      href: data.href,
      revision: data.revision,
      text: data.id.replace(/[/_-]/g, ' ') + ' ' + data.summary,
    });
  }
  return Response.json(destinations);
}
