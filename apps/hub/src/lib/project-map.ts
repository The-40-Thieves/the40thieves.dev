import { INSTALL_CLIENTS, type ProjectEntry } from '@the40thieves/schemas';
import { identity } from './identity.ts';
import type { AtlasRow } from './tool-atlas.ts';

type Entry = Pick<ProjectEntry, 'slug' | 'name' | 'listed' | 'hub'>;

// A published package can be the project's only installation route.
export function projectInstallation(project: Entry, entries: Entry[]) {
  const installs = INSTALL_CLIENTS.flatMap((client) => {
    const snippet = project.hub?.install[client];
    return snippet ? [{ client, snippet }] : [];
  });
  const distributors = projectMap(entries, []).routes.filter(({ projects }) =>
    projects.some(({ slug }) => slug === project.slug),
  );
  return { installs, distributors, hasInstall: installs.length > 0 || distributors.length > 0 };
}

function packageCommand(slug: string) {
  if (slug === 'homebrew-tap') return /^brew install the-40-thieves\/tap\/([a-z0-9-]+)$/;
  if (slug === 'scoop-bucket') return /^scoop install the-40-thieves\/([a-z0-9-]+)$/;
}

const scoopSetup = 'scoop bucket add the-40-thieves https://github.com/The-40-Thieves/scoop-bucket';

// Split only complete, recognized routes. Keep the original shell block intact
// if the publisher adds a prerequisite or a destination isn't in the catalog.
export function packageSteps(source: Entry, entries: Entry[]) {
  const pattern = packageCommand(source.slug);
  if (!pattern || !source.listed || !source.hub) return [];
  const lines =
    source.hub.install.shell
      ?.split('\n')
      .map((line) => line.trim())
      .filter(Boolean) ?? [];
  const scoop = source.slug === 'scoop-bucket';
  if (scoop && (lines[0] !== scoopSetup || lines.length < 2)) return [];
  const steps: { command: string; slug: string; title: string; purpose: string }[] = [];
  for (const command of lines) {
    if (scoop && !steps.length) {
      steps.push({
        command,
        slug: source.slug,
        title: 'Bucket setup',
        purpose: 'Run once in PowerShell on Windows x64.',
      });
      continue;
    }
    const target = pattern.exec(command)?.[1];
    const project = entries.find((p) => p.listed && p.slug === target);
    if (
      !project ||
      project.slug === source.slug ||
      steps.some((step) => step.slug === project.slug)
    )
      return [];
    const { name, summary } = identity(project.slug, project.name, project.hub?.tagline ?? '');
    steps.push({ command, slug: project.slug, title: name, purpose: summary });
  }
  return steps;
}

// Build inputs are documented separately from runtime and distribution dependencies.
export function buildInputs(entries: Pick<Entry, 'listed' | 'slug' | 'name'>[]) {
  const listed = entries.filter((p) => p.listed);
  if (!listed.some((p) => p.slug === 'the40thieves-dev')) return [];
  return listed.flatMap((p) => {
    const input = (
      {
        'alexandria-mcp': ['Source availability probe', 'scripts/lib/probe-sources.ts'],
        'audio-forge': [
          'Mastering engine',
          'workers/sandbox/public/local/audio-forge/forge-0.1.0.wasm',
        ],
        'reliquary-tc': ['Markdown index', 'workers/sandbox/public/local/reliquary-tc/search.mjs'],
      } as Partial<Record<string, [string, string]>>
    )[p.slug];
    return input
      ? [{ slug: p.slug, name: identity(p.slug, p.name, '').name, label: input[0], file: input[1] }]
      : [];
  });
}

// Only draw distribution links explicitly present in published install commands.
// An MCP client or a shared topic isn't evidence of a package dependency.
export function projectMap(entries: Entry[], atlas: Pick<AtlasRow, 'id' | 'tools'>[]) {
  const counts = new Map<string, number>(atlas.map((row) => [row.id, row.tools.length]));
  const nodes = entries
    .filter((p) => p.listed)
    .map(({ slug, name, hub }) => ({
      slug,
      name: identity(slug, name, '').name,
      tools: counts.get(slug) ?? 0,
      install: hub?.install.shell ?? '',
    }));
  const included = new Set<string>();
  const routes = nodes.flatMap((source) => {
    const command = packageCommand(source.slug);
    if (!command) return [];
    const targets = new Set(
      source.install.split('\n').map((line) => command.exec(line.trim())?.[1]),
    );
    const projects = nodes.filter((n) => n.slug !== source.slug && targets.has(n.slug));
    if (!projects.length) return [];
    for (const project of [source, ...projects]) included.add(project.slug);
    return [{ source, projects }];
  });
  return {
    routes,
    other: nodes.filter((n) => !included.has(n.slug)),
    maximum: Math.max(1, ...nodes.map((n) => n.tools)),
  };
}
