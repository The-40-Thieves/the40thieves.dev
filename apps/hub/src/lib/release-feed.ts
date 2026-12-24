import rss from '@astrojs/rss';
import type { ProjectEntry } from '@the40thieves/schemas';
import { latestReleases } from './catalog.ts';
import { renderReleaseNotes } from './markdown.ts';

// Keep the global and project feeds on the same snapshot. No placeholder releases.
export function releaseFeed(entries: ProjectEntry[], name: string, site: string) {
  return rss({
    title: name + ' releases',
    description: 'Latest releases of ' + name + '.',
    site,
    items: latestReleases(entries).map(({ entry, release }) => ({
      title: `${entry.name} ${release.tag}`,
      link: release.url,
      pubDate: new Date(release.published_at),
      description: entry.hub?.tagline ?? entry.description ?? entry.name,
      content: renderReleaseNotes(release.body),
    })),
    customData: '<language>en</language>',
  });
}
