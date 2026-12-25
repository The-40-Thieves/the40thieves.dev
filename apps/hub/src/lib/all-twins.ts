import { reports, reportText } from './benchmarks.ts';
import { buildManifest, twinPath } from '@the40thieves/manifest';
import type { Manifest } from '@the40thieves/schemas';
import { getCollection } from 'astro:content';

import { homeSpotlight } from './home-spotlight.ts';
import { designLibrary } from './design-library.ts';
import { projectGuides } from './mintlify.ts';
import { toolAtlas } from './tool-atlas.ts';
import { directory } from './stack.ts';
import { publication } from './publication.ts';
import { sourcesFile } from './sources.ts';
import {
  changelogTwin,
  codecalcTwin,
  designLibraryTwin,
  indexTwin,
  notFoundTwin,
  projectTwin,
  projectsTwin,
  sourcesTwin,
  tryTwin,
  type Twin,
} from './twins.ts';

/**
 * Every Markdown twin the site serves, in manifest page order, rendered once from the
 * collections (the same data the HTML pages read). The twin routes and `/llms-full.txt`
 * all draw from here, so the two can never disagree.
 */
export async function collectTwins(): Promise<{ manifest: Manifest; twins: Twin[] }> {
  const build = __BUILD_INFO__;
  const { entries, guides } = await publication();
  const posts = (await getCollection('changelog')).map((entry) => entry.data);
  const home = (await getCollection('home')).at(0)?.data;
  const showcases = new Map(
    (await getCollection('showcases')).map(({ data }) => [data.slug, data]),
  );
  const manifest = buildManifest(
    entries,
    build,
    posts,
    guides,
    new Map([...showcases].map(([slug, data]) => [slug, data.summary])),
  );
  const bySlug = new Map(entries.map((entry) => [entry.slug, entry]));
  const listed = new Set(entries.filter((entry) => entry.listed).map((entry) => entry.slug));
  const spotlight = await homeSpotlight(entries);
  const benchmarks = reports(entries);
  const twins = manifest.pages.map((page): Twin => {
    const path = twinPath(page);
    if (page === '/') return { path, markdown: indexTwin(entries, spotlight, build, home, posts) };
    if (page === '/projects/') return { path, markdown: projectsTwin(entries, build, showcases) };
    if (page === '/tools/')
      return {
        path,
        markdown: [
          '# Tool Atlas | The 40 Thieves',
          '',
          'HTML version: ' + build.site + '/tools/',
          '',
          'Find MCP tools and combine servers in the Stack Builder for Claude Code, Cursor or VS Code. Review local paths and permissions before installing.',
          '',
          ...toolAtlas(entries, guides, []).flatMap(({ id, tools, docs }) => [
            '## [' + directory[id].name + '](' + build.site + '/' + id + '/)',
            '',
            directory[id].summary + ' [Documentation or source](' + docs + ')',
            '',
            ...tools.map((t) => '- ' + (t.href ? '[' + t.name + '](' + t.href + ')' : t.name)),
            '',
          ]),
        ].join('\n'),
      };
    const benchmark = benchmarks.find((item) => item.path === page);
    if (benchmark) return { path, markdown: reportText(benchmark.slug, build.site) };
    if (page === '/404/') return { path, markdown: notFoundTwin(build) };
    if (page === '/changelog/')
      return { path, markdown: changelogTwin(posts, listed, build, entries) };
    if (page === '/alexandria/sources/') return { path, markdown: sourcesTwin(sourcesFile, build) };
    if (page === '/alexandria/try/') return { path, markdown: tryTwin(build) };
    if (page === '/codecalc/try/') return { path, markdown: codecalcTwin(build) };
    if (page === '/reliquary-tc/try/' || page === '/audio-forge/try/') {
      const vault = page === '/reliquary-tc/try/';
      const label = vault ? 'Reliquary-TC' : 'Audio Forge';
      const intro = vault
        ? 'Search 200 synthetic Markdown notes by word or heading. No vault access, uploads or model downloads.'
        : 'Master up to 30 seconds of mono or stereo audio locally. The Audio Forge limiter runs in WebAssembly. No uploads.';
      return {
        path,
        markdown: [
          '# ' + label + ' playground',
          '',
          'HTML version: ' + build.site + page,
          '',
          intro,
          '',
          'Project: ' + build.site + page.replace('try/', ''),
          '',
        ].join('\n'),
      };
    }
    if (page === '/design/library/')
      return { path, markdown: designLibraryTwin(designLibrary, build) };
    const slug = page.replace(/^\/|\/$/g, '');
    const project = bySlug.get(slug);
    if (!project) throw new Error(`manifest page ${page} has no project entry`);
    return {
      path,
      markdown: projectTwin(
        project,
        build,
        showcases.get(slug),
        posts,
        projectGuides(slug, guides),
      ),
    };
  });
  return { manifest, twins };
}

/** The twin at `path`, or a build error: a route must never serve a twin outside the manifest. */
export async function twinAt(path: string): Promise<string> {
  const { twins } = await collectTwins();
  const twin = twins.find((candidate) => candidate.path === path);
  if (!twin) throw new Error(`no twin at ${path}; is the page in manifest.pages?`);
  return twin.markdown;
}
