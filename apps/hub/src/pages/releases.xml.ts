import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';

import { latestReleases } from '../lib/catalog.ts';
import { renderReleaseNotes } from '../lib/markdown.ts';

/** One item per latest release from the same listed projects as the changelog. */
export async function GET(): Promise<Response> {
  const entries = (await getCollection('projects')).map((entry) => entry.data);
  const build = __BUILD_INFO__;
  const items = latestReleases(entries).map(({ entry, release }) => ({
    title: `${entry.name} ${release.tag}`,
    link: release.url,
    pubDate: new Date(release.published_at),
    description: entry.hub?.tagline ?? entry.description ?? entry.name,
    content: renderReleaseNotes(release.body),
  }));
  return rss({
    title: 'The 40 Thieves releases',
    description: 'Latest releases of The 40 Thieves open-source tools.',
    site: build.site,
    items,
    customData: '<language>en</language>',
  });
}
