import { getCollection } from 'astro:content';
import type { ProjectEntry } from '@the40thieves/schemas';
import { catalog, projectName } from '../../lib/catalog.ts';
import { releaseFeed } from '../../lib/release-feed.ts';

export async function getStaticPaths() {
  return catalog((await getCollection('projects')).map((e) => e.data)).map((project) => ({
    params: { slug: project.slug },
    props: { project },
  }));
}

export function GET({ props: { project } }: { props: { project: ProjectEntry } }) {
  const page = new URL('/' + project.slug + '/', __BUILD_INFO__.site);
  return releaseFeed([project], projectName(project), page.href);
}
