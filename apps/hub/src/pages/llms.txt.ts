import { reports } from '../lib/benchmarks.ts';
import { getCollection } from 'astro:content';
import { catalog, projectSummary } from '../lib/catalog.ts';

function line(name: string, url: string, summary: string | null | undefined): string {
  return summary ? `- [${name}](${url}): ${summary}` : `- [${name}](${url})`;
}

/**
 * Short index for agents, linking each project's Markdown twin (P3-S2); the contract
 * test keeps every name inside manifest.json, and `/llms-full.txt` carries the twins whole.
 */
export async function GET(): Promise<Response> {
  const entries = (await getCollection('projects')).map((entry) => entry.data);
  const site = __BUILD_INFO__.site;
  const projects = catalog(entries);
  const summaries = new Map(
    (await getCollection('showcases')).map(({ data }) => [data.slug, data.summary]),
  );
  const lines = [
    '# The 40 Thieves',
    '',
    '> Open-source projects, documentation and releases.',
    '',
    `Machine-readable index of everything on this site: ${site}/manifest.json`,
    `Everything in one file: ${site}/llms-full.txt`,
    `How agents should read this site: ${site}/AGENTS.md`,
    '',
    '## Projects',
    `Catalog: ${site}/projects.md (HTML: ${site}/projects/)`,
    `Discover the project and documentation search tools at ${site}/.well-known/ard.json`,
    '',
    ...projects.map((entry) =>
      line(
        entry.name,
        `${site}/${entry.slug}.md`,
        summaries.get(entry.slug) ?? projectSummary(entry),
      ),
    ),
    '',
    ...reports(projects).map(
      ({ report, path }) =>
        report.name +
        ' benchmarks: ' +
        site +
        path.slice(0, -1) +
        '.md (HTML: ' +
        site +
        path +
        ')',
    ),
    ...projects
      .filter((p) => ['reliquary-tc', 'audio-forge'].includes(p.slug))
      .map((p) => `${p.name} playground: ${site}/${p.slug}/try.md (HTML: ${site}/${p.slug}/try/)`),
    `Releases feed: ${site}/releases.xml`,
    `Tool Atlas and Stack Builder: ${site}/tools.md (HTML: ${site}/tools/)`,
    `Changelog: ${site}/changelog.md (HTML: ${site}/changelog/)`,
    `alexandria source routing matrix: ${site}/alexandria/sources.md (HTML: ${site}/alexandria/sources/, JSON: ${site}/alexandria/sources.json)`,
    `Try alexandria (keyless public search, optional cited answers): ${site}/alexandria/try.md (HTML: ${site}/alexandria/try/)`,
    `CodeCalc (Python, R, WebAssembly and binary): ${site}/codecalc/try.md (HTML: ${site}/codecalc/try/)`,
    `Design resource library, licence-checked: ${site}/design/library.md (HTML: ${site}/design/library/, JSON: ${site}/design/library.json)`,
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
