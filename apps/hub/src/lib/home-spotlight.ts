import { getCollection } from 'astro:content';
import type { ProjectEntry } from '@the40thieves/schemas';

// Use the same publication rule for the homepage, Markdown and full-text feed.
export async function homeSpotlight(entries: ProjectEntry[]) {
  const latest = (await getCollection('spotlights'))
    .map((entry) => entry.data)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .at(0);
  const website = entries.find((p) => p.listed && p.slug === 'the40thieves-dev');
  if (
    latest &&
    ['the-hub-is-live', 'hub-live'].includes(latest.slug) &&
    website &&
    Date.parse(website.head.committed_at) > Date.parse(latest.published_at)
  )
    return null;
  return latest ?? null;
}
