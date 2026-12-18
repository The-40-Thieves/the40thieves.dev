import {
  passagesFor,
  validPage,
  scopeFor,
  type ScopeProject,
  type EvidencePage,
} from '@the40thieves/manifest/evidence';

async function read(slug: string, signal: AbortSignal): Promise<unknown[]> {
  try {
    const res = await fetch('/guide-passages/' + slug + '.json', {
      signal,
      redirect: 'error',
      cache: 'no-cache',
    });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as unknown[]) : [];
  } catch {
    signal.throwIfAborted();
    return [];
  }
}

// The URL contains only a catalog slug. Match the question in this tab.
export async function searchGuides(query: string, projects: ScopeProject[], signal: AbortSignal) {
  const { slugs, words } = scopeFor(query, projects);
  if (!words.length) return [];
  let scope = slugs;
  if (!scope.length) {
    const directory = await read('_directory', signal);
    const candidates = directory.flatMap((row) => {
      if (
        !row ||
        typeof row !== 'object' ||
        !('slug' in row) ||
        typeof row.slug !== 'string' ||
        !('terms' in row) ||
        typeof row.terms !== 'string' ||
        !projects.some((p) => p.slug === row.slug)
      )
        return [];
      const set = new Set(row.terms.split(' '));
      const score = words.filter((w) => set.has(w)).length;
      return score >= Math.ceil(words.length * 0.65) ? [{ slug: row.slug, score }] : [];
    });
    scope = candidates.sort((a, b) => b.score - a.score).map((c) => c.slug);
  }
  const pages: EvidencePage[] = [];
  for (const slug of scope) {
    if (!/^[a-z0-9-]+$/.test(slug)) continue;
    const rows = await read(slug, signal);
    pages.push(...rows.filter(validPage).filter((p) => p.id.split('/')[0] === slug));
    if (!slugs.length && passagesFor(query, projects, pages).length >= 3) break;
  }
  signal.throwIfAborted();
  return passagesFor(query, projects, pages);
}
