import type { Store } from './store.ts';

// No user-controlled query, commit messages, issue titles or private repository names.
export const ACTIVITY_KEY = 'public-activity:v1';
const query = `query {
 organization(login:"The-40-Thieves") {
  repositories(first:100,privacy:PUBLIC,isFork:false,isArchived:false) {
   totalCount nodes {
    url repositoryTopics(first:100){nodes{topic{name}}}
    defaultBranchRef{target{...on Commit{oid statusCheckRollup{state}}}}
    issues(states:OPEN){totalCount}
    pullRequests(states:OPEN){totalCount}
    milestones(states:OPEN){totalCount}
   }
  }
 }
}`;
interface Count {
  totalCount: number;
}
interface Node {
  url: string;
  repositoryTopics: { nodes: { topic: { name: string } }[] };
  defaultBranchRef: { target: { oid: string; statusCheckRollup: { state: string } | null } } | null;
  issues: Count;
  pullRequests: Count;
  milestones: Count;
}
interface Catalog {
  projects: { repo: string; listed: boolean; page: string | null }[];
}
interface Result {
  errors?: unknown[];
  data: { organization: { repositories: { totalCount: number; nodes: Node[] } } };
}
export async function refreshActivity(store: Store, token: string, request: typeof fetch = fetch) {
  const init = { signal: AbortSignal.timeout(12000) };
  const [site, github] = await Promise.all([
    request('https://the40thieves.dev/manifest.json', init),
    request('https://api.github.com/graphql', {
      ...init,
      method: 'POST',
      redirect: 'error',
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': 'application/json',
        'user-agent': 'the40thieves.dev activity',
      },
      body: JSON.stringify({ query }),
    }),
  ]);
  if (!site.ok || !github.ok) throw new Error('Activity source unavailable');
  const catalog = await site.json<Catalog>();
  const result = await github.json<Result>();
  if (result.errors?.length) throw new Error('Incomplete GitHub response');
  const repos = result.data.organization.repositories;
  if (repos.nodes.length !== repos.totalCount) throw new Error('Incomplete public catalog');
  const listed = new Set(catalog.projects.filter((p) => p.listed && p.page).map((p) => p.repo));
  const rows = [];
  for (const n of repos.nodes) {
    if (
      !listed.has(n.url) ||
      !n.defaultBranchRef ||
      n.repositoryTopics.nodes.some((t) => t.topic.name === 'hub-exclude')
    )
      continue;
    const head = n.defaultBranchRef.target;
    rows.push({
      repo: n.url,
      sha: head.oid,
      checks: head.statusCheckRollup?.state ?? null,
      issues: n.issues.totalCount,
      pulls: n.pullRequests.totalCount,
      milestones: n.milestones.totalCount,
    });
  }
  await store.put(ACTIVITY_KEY, JSON.stringify({ at: new Date().toISOString(), rows }), {
    expirationTtl: 900,
  });
}
