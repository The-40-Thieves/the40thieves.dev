import { readFile } from 'node:fs/promises';
import { docsHome, parseGuides } from '../lib/mintlify.ts';

async function readIndex(url: string) {
  const request = async (signal: AbortSignal) => {
    const response = await fetch(url, { signal, redirect: 'error' });
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    return response.text();
  };

  // A cold index can time out during CI. Retry that same revision once,
  // including timeouts while reading the body, with a fresh deadline.
  const deadline = () => AbortSignal.timeout(8000);
  const signal = deadline();
  try {
    return await request(signal);
  } catch (error) {
    if (!signal.aborted) throw error;
    return request(deadline());
  }
}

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
    const pages = parseGuides(await readIndex(index.href));
    if (!pages.length) throw new Error('Empty documentation index');
    console.info('Mintlify guides loaded:', pages.length);
    return pages;
  } catch (error) {
    console.warn('Mintlify index unavailable. Keeping project documentation links.', error);
    return [];
  }
}
