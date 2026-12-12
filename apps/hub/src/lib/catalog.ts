import type { ProjectEntry } from '@the40thieves/schemas';

const priority = ['reliquary-tc', 'agent-graph', 'caravanserai'];

/** Keep editorial order separate from the alphabetical repository feed. */
export function catalog(entries: ProjectEntry[]) {
  const bySlug = new Map(entries.map((entry) => [entry.slug, entry]));
  const featured = priority.flatMap((slug) => {
    const entry = bySlug.get(slug);
    if (!entry) return [];
    // Caravanserai has a public repository but no install yet. Respect explicit opt-outs.
    return entry.listed || (slug === 'caravanserai' && !entry.hub) ? [entry] : [];
  });
  const rest = entries
    .filter((entry) => !featured.includes(entry))
    .sort((a, b) => a.slug.localeCompare(b.slug));
  const tools = rest.filter((entry) => entry.listed);
  const projects = [...featured, ...tools];
  return {
    flagship: featured.find((entry) => entry.slug === 'reliquary-tc'),
    related: featured.filter((entry) => entry.slug !== 'reliquary-tc'),
    projects,
    listed: projects.filter((entry) => entry.listed),
    tools,
    other: rest.filter((entry) => !entry.listed),
  };
}
