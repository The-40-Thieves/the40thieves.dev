import { getCollection, getEntry } from 'astro:content';
import { guideRevision, repositoryRevision } from '@the40thieves/manifest/publication';
import { filterPublication } from './mintlify.ts';

export async function publication() {
  const source = await getEntry('guides', 'published');
  if (!source) throw new Error('Missing guide snapshot');
  const projects = (await getCollection('projects')).map((e) => e.data);
  const { entries, guides } = filterPublication(projects, source.data.pages);
  return {
    entries,
    guides,
    snapshot: {
      ...source.data,
      pages: guides,
      revision: guideRevision(guides),
      repositories: repositoryRevision(projects),
    },
  };
}
