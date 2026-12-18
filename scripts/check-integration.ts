// Runs in its own job so content drift never masks an availability incident.
import { canonicalHref } from './lib/canonical.ts';
import {
  decodeTrialToken,
  SITE_TRIAL_ORIGIN,
  TRIAL_ENTRIES,
  type TrialEntry,
} from '../apps/hub/src/lib/origin-trials.ts';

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
  if (!Number.isFinite(age) || age < -60000 || age >= 900000)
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
      const url = site + String(p.page);
      const html = await load(url);
      if (canonicalHref(html) !== url) errors.push('Incorrect canonical on ' + p.slug);
      if (!html.includes('href="' + p.repo + '"')) errors.push('Missing source link on ' + p.slug);
    } catch (error) {
      errors.push('Page failed for ' + p.slug + ': ' + String(error));
    }
  }
  return errors;
}

/** Check the two submitted sitemaps without following URLs supplied by remote XML. */
export async function checkSitemaps(listed: Project[], load: (url: string) => Promise<string>) {
  const errors: string[] = [];
  async function locations(url: string) {
    try {
      const xml = await load(url);
      return new Set(
        Array.from(xml.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<loc>([^<]+)<\/loc>/g), (m) =>
          m[1]?.trim(),
        ),
      );
    } catch (error) {
      errors.push('Sitemap failed for ' + url + ': ' + String(error));
      return null;
    }
  }
  const [index, hub, docs] = await Promise.all([
    locations(site + '/sitemap-index.xml'),
    locations(site + '/sitemap-0.xml'),
    locations('https://docs.the40thieves.dev/sitemap.xml'),
  ]);
  if (index && !index.has(site + '/sitemap-0.xml')) errors.push('Missing hub sitemap in index');
  if (hub) {
    for (const path of ['/', '/projects/', ...listed.map((p) => String(p.page))]) {
      if (!hub.has(site + path)) errors.push('Missing from hub sitemap ' + path);
    }
  }
  if (docs && !docs.has('https://docs.the40thieves.dev/reliquary-tc'))
    errors.push('Missing Reliquary landing page in docs sitemap');
  return errors;
}

/** Expiring optional browser trials do not constitute a site outage. */
export function trialWarnings(entries: readonly TrialEntry[], now: number) {
  const warnings: string[] = [];
  for (const { browser, token } of entries) {
    try {
      const data = decodeTrialToken(token);
      if (data.origin !== SITE_TRIAL_ORIGIN || data.feature !== 'WebMCP') {
        warnings.push(browser + ' trial is not for WebMCP on the40thieves.dev');
        continue;
      }
      const end = data.expiry * 1000;
      if (end - now <= 7 * 86400000) {
        const verb = end <= now ? ' expired ' : ' expires ';
        warnings.push(browser + ' WebMCP trial' + verb + new Date(end).toISOString());
      }
    } catch {
      warnings.push(browser + ' WebMCP trial token could not be decoded');
    }
  }
  return warnings;
}

async function main() {
  for (const warning of trialWarnings(TRIAL_ENTRIES, Date.now())) {
    console.warn(process.env['GITHUB_ACTIONS'] ? '::warning::' + warning : warning);
  }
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
  const [sitemaps, pages] = await Promise.all([
    checkSitemaps(listed, get),
    checkPages(listed, get),
  ]);
  errors.push(...sitemaps, ...pages);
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
