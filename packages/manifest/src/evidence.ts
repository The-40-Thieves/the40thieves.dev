import { projectMatch } from './project-lookup.ts';

export interface Passage {
  heading: string;
  text: string;
}
export interface EvidencePage {
  id: string;
  title: string;
  href: string;
  revision: string;
  passages: Passage[];
}
export type Citation = Omit<EvidencePage, 'passages'> & Passage;
export type ScopeProject = { slug: string; name: string };
export const guideOrigin = 'https://docs.the40thieves.dev/';

export function validPage(value: unknown): value is EvidencePage {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<EvidencePage>;
  return (
    typeof p.id === 'string' &&
    /^[\w-]+(?:\/[\w-]+)*$/.test(p.id) &&
    p.href === guideOrigin + p.id &&
    typeof p.revision === 'string' &&
    /^[a-f0-9]{64}$/.test(p.revision) &&
    typeof p.title === 'string' &&
    Array.isArray(p.passages) &&
    (p.passages as unknown[]).every(
      (s) =>
        typeof s === 'object' &&
        s !== null &&
        'text' in s &&
        'heading' in s &&
        typeof s.text === 'string' &&
        s.text.length <= 360 &&
        typeof s.heading === 'string' &&
        s.heading.length <= 140,
    )
  );
}

const ignored = new Set(
  'the and for from with what which does can how are why who when where this that you your mean means about show tell find using guide guides docs documentation please could should would have has into use'.split(
    ' ',
  ),
);
export function terms(q: string) {
  return [
    ...new Set(
      (
        q
          .normalize('NFC')
          .toLowerCase()
          .match(/[\p{L}\p{N}]+/gu) ?? []
      ).filter((w) => w.length > 2 && !ignored.has(w)),
    ),
  ];
}

export function scopeFor(query: string, projects: ScopeProject[]) {
  const matches = projects.map((p) => ({ p, rank: projectMatch(query, p) }));
  const best = Math.max(0, ...matches.map((m) => m.rank));
  const selected = matches.filter((m) => m.rank === best && best).map((m) => m.p);
  const names = new Set(selected.flatMap((p) => terms(p.slug + ' ' + p.name)));
  const words = terms(query).filter((w) => !names.has(w));
  return { slugs: selected.map((p) => p.slug), words };
}

export function vocabulary(pages: EvidencePage[]) {
  return [
    ...new Set(
      pages.flatMap((p) =>
        terms([p.title, ...p.passages.flatMap((s) => [s.heading, s.text])].join(' ')),
      ),
    ),
  ]
    .sort()
    .join(' ');
}

// One citation per source. A scope match alone never counts as textual evidence.
export function passagesFor(
  query: string,
  projects: ScopeProject[],
  pages: EvidencePage[],
  limit = 3,
): Citation[] {
  const { slugs, words } = scopeFor(query, projects);
  if (!words.length) return [];
  const allowed = new Set(slugs.length ? slugs : projects.map((p) => p.slug));
  const matches: { score: number; hit: Citation }[] = [];
  for (const { passages, ...page } of pages) {
    const slug = page.id.split('/')[0] ?? '';
    if (!allowed.has(slug)) continue;
    const title = new Set(terms(page.title));
    let best = 0,
      hit: Citation | undefined;
    for (const passage of passages) {
      // Most passages contain none of the terms. Skip tokenizing those on each search.
      const content = (passage.heading + ' ' + passage.text).normalize('NFC').toLowerCase();
      if (!words.some((word) => content.includes(word))) continue;
      const body = new Set(terms(passage.text)),
        head = new Set(terms(passage.heading));
      let score = 0,
        count = 0;
      for (const w of words) {
        if (body.has(w) || head.has(w) || title.has(w)) count++;
        score += Number(body.has(w)) * 3 + Number(head.has(w)) * 2 + Number(title.has(w));
      }
      if (!words.some((w) => body.has(w) || head.has(w)) || count < Math.ceil(words.length * 0.65))
        continue;
      score += count * 10;
      if (score > best) {
        best = score;
        hit = { ...page, ...passage };
      }
    }
    if (hit) matches.push({ score: best, hit });
  }
  return matches
    .sort((a, b) => b.score - a.score || a.hit.id.localeCompare(b.hit.id))
    .slice(0, limit)
    .map((m) => m.hit);
}
