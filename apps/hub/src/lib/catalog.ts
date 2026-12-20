import { identity } from './identity.ts';
import type { ProjectEntry } from '@the40thieves/schemas';

/** One alphabetical directory, independent of release and metadata availability. */
export function catalog(entries: ProjectEntry[]) {
  const projects = entries.filter((p) => p.listed).sort((a, b) => a.slug.localeCompare(b.slug));
  return projects;
}

export function latestReleases(entries: ProjectEntry[]) {
  return entries
    .flatMap((entry) => (entry.listed && entry.release ? [{ entry, release: entry.release }] : []))
    .sort(
      (a, b) =>
        b.release.published_at.localeCompare(a.release.published_at) ||
        a.entry.slug.localeCompare(b.entry.slug),
    );
}

export function projectName(project: ProjectEntry) {
  return identity(project.slug, project.name, '').name;
}

export { projectSummary, readmeIntro } from '@the40thieves/manifest';

/** A GitHub About URL may already point to this project, the hub, or its docs. */
export function externalHomepage(project: ProjectEntry, site: string, docs: string | null) {
  if (!project.homepage) return null;
  const url = new URL(project.homepage);
  if (!['https:', 'http:'].includes(url.protocol)) return null;
  const key = (u: URL) => u.host.toLowerCase() + u.pathname.replace(/\/+$/, '');
  return [site, '/' + project.slug + '/', docs].some(
    (target) => target && key(new URL(target, site)) === key(url),
  )
    ? null
    : url.href;
}

export function githubLinks(project: ProjectEntry) {
  const activity = project.activity;
  const counted = (label: string, total?: number) =>
    total === undefined ? label : label + ' (' + String(total) + ')';
  const paths = [
    ['Commit history', '/commits'],
    [counted('Pull requests', activity?.pulls), '/pulls'],
    ['Contributors', '/graphs/contributors'],
    ['Builds', '/actions'],
  ];
  if (project.issuesEnabled)
    paths.push(
      [counted('Open issues', activity?.issues), '/issues'],
      [counted('Milestones', activity?.milestones), '/milestones'],
      ['Report an issue', '/issues/new/choose'],
    );
  if (project.discussionsEnabled) paths.push(['Discussions', '/discussions']);
  if (project.release) paths.push(['All releases', '/releases']);
  return paths.map(([label, path]) => ({ label, href: project.url + path }));
}
