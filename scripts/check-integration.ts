// Runs in its own job so content drift never masks an availability incident.
const site = 'https://the40thieves.dev';
const owner = 'The-40-Thieves';
const api = 'https://api.github.com';
interface Project {
  repo: string;
  page: string | null;
  slug: string;
  listed: boolean;
  release: { url: string } | null;
}
interface Run {
  conclusion: string | null;
  html_url: string;
  created_at: string;
}
export function checkIntegration(
  projects: Project[],
  profile: string,
  feed: string,
  activity: { at: string; rows: { repo: string }[] },
  now: number,
) {
  const errors: string[] = [];
  const listed = projects.filter((p) => p.listed && p.page);
  if (!listed.length) errors.push('No public projects');
  const age = now - Date.parse(activity.at);
  if (!Number.isFinite(age) || age < -60000 || age > 900000)
    errors.push('GitHub activity is stale');
  for (const p of listed) {
    if (
      !profile.includes('](' + site + String(p.page) + ')') ||
      !profile.includes('](' + p.repo + ')')
    )
      errors.push('Profile missing ' + p.slug);
    if (!activity.rows.some((r) => r.repo === p.repo))
      errors.push('Missing GitHub activity for ' + p.slug);
    if (p.release && !feed.includes(p.release.url.replaceAll('&', '&amp;')))
      errors.push('Missing release for ' + p.slug);
  }
  if (activity.rows.some((r) => !listed.some((p) => p.repo === r.repo)))
    errors.push('Unexpected repository in activity');
  return errors;
}
/** Skip runs without an outcome: queued, in progress, cancelled or skipped. */
export function checkDeployment(runs: Run[]) {
  const last = runs.find((r) => r.conclusion && !['cancelled', 'skipped'].includes(r.conclusion));
  if (!last) return ['No completed deployment in the last ' + String(runs.length) + ' runs'];
  return last.conclusion === 'success'
    ? []
    : ['Latest completed deployment failed ' + last.html_url];
}
async function get(url: string) {
  const headers: Record<string, string> = { 'user-agent': 'the40thieves.dev consistency monitor' };
  if (new URL(url).origin === api && process.env['GH_TOKEN'])
    headers['authorization'] = 'Bearer ' + process.env['GH_TOKEN'];
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (response.status !== 200)
    throw new Error(new URL(url).pathname + ' HTTP ' + String(response.status));
  return response.text();
}
/** Report a page that fails to load with the other errors instead of ending the run. */
export async function checkPages(listed: Project[], load: (url: string) => Promise<string>) {
  const errors: string[] = [];
  for (const p of listed) {
    if (
      !/^\/[a-z0-9-]+\/$/.test(p.page ?? '') ||
      !p.repo.startsWith('https://github.com/' + owner + '/')
    )
      throw new Error('Invalid public directory entry');
    try {
      const html = await load(site + String(p.page));
      if (!html.includes('href="' + p.repo + '"')) errors.push('Missing source link on ' + p.slug);
    } catch (error) {
      errors.push('Page failed for ' + p.slug + ': ' + String(error));
    }
  }
  return errors;
}
async function main() {
  const [catalog, profile, feed, stats] = await Promise.all([
    get(site + '/manifest.json'),
    get('https://raw.githubusercontent.com/' + owner + '/.github/main/profile/README.md'),
    get(site + '/releases.xml'),
    get(site + '/activity.json'),
  ]);
  const { projects } = JSON.parse(catalog) as { projects: Project[] };
  const errors = checkIntegration(
    projects,
    profile,
    feed,
    JSON.parse(stats) as { at: string; rows: { repo: string }[] },
    Date.now(),
  );
  const listed = projects.filter((p) => p.listed && p.page);
  errors.push(...(await checkPages(listed, get)));
  if (process.env['GH_TOKEN']) {
    const { workflow_runs: runs } = JSON.parse(
      await get(
        api +
          '/repos/' +
          owner +
          '/the40thieves.dev/actions/workflows/deploy.yml/runs?status=completed&per_page=20',
      ),
    ) as { workflow_runs: Run[] };
    errors.push(...checkDeployment(runs));
  }
  if (errors.length) throw new Error(errors.join(' / '));
  console.log(
    String(listed.length) +
      ' public projects match the profile, activity, release feed and website.',
  );
}
if (import.meta.main) await main();
