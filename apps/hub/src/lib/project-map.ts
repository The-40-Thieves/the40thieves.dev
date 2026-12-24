import type { ProjectEntry } from '@the40thieves/schemas';
import { identity } from './identity.ts';
import type { AtlasRow } from './tool-atlas.ts';

type Entry = Pick<ProjectEntry, 'slug' | 'name' | 'listed' | 'hub'>;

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
    const command =
      source.slug === 'homebrew-tap'
        ? /^brew install the-40-thieves\/tap\/([a-z0-9-]+)$/
        : source.slug === 'scoop-bucket'
          ? /^scoop install the-40-thieves\/([a-z0-9-]+)$/
          : undefined;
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
