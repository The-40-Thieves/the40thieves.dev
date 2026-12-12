import { readFile } from 'node:fs/promises';
import { docsHome, parseGuides } from '../lib/mintlify.ts';

export async function mintlifyLoader() {
  const fixture =
    process.env.HUB_DOCS_FIXTURE ??
    (process.env.HUB_GITHUB_FIXTURE
      ? new URL('../../tests/fixtures/mintlify.txt', import.meta.url)
      : undefined);
  if (fixture) return parseGuides(await readFile(fixture, 'utf8'));

  try {
    // A docs deployment can leave different CDN regions serving different revisions.
    // Share an index within each workflow run, including builds of the same commit.
    const index = new URL('llms.txt', docsHome);
    const run = process.env.GITHUB_RUN_ID;
    if (run) index.searchParams.set('build', run + '-' + (process.env.GITHUB_RUN_ATTEMPT ?? '1'));
    const response = await fetch(index.href, {
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const pages = parseGuides(await response.text());
    if (!pages.length) throw new Error('Empty documentation index');
    console.info('Mintlify guides loaded:', pages.length);
    return pages;
  } catch (error) {
    console.warn('Mintlify index unavailable. Keeping project documentation links.', error);
    return [];
  }
}
