import { repositoryRevision } from '../../../packages/manifest/src/publication.ts';
import type { Store } from './store.ts';

// No user-controlled query, commit messages, issue titles or private repository names.
export const ACTIVITY_KEY = 'public-activity:v1';
const query = `query($checks:Boolean!, $after:String) {
 organization(login:"The-40-Thieves") {
  repositories(first:100,after:$after,privacy:PUBLIC,isFork:false,isArchived:false) {
   totalCount pageInfo { hasNextPage endCursor } nodes {
    url description homepageUrl
    latestRelease{tagName name publishedAt description isPrerelease}
    repositoryTopics(first:100){nodes{topic{name}}}
    defaultBranchRef{target{...on Commit{oid statusCheckRollup @include(if:$checks){state}}}}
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
  description: string | null;
  homepageUrl: string | null;
  latestRelease: {
    tagName: string;
    name: string | null;
    publishedAt: string;
    description: string | null;
    isPrerelease: boolean;
  } | null;
  repositoryTopics: { nodes: { topic: { name: string } }[] };
  defaultBranchRef: {
    target: { oid: string; statusCheckRollup?: { state: string } | null };
  } | null;
  issues: Count;
  pullRequests: Count;
  milestones: Count;
}
interface Catalog {
  projects: { repo: string; slug: string; listed: boolean; page: string | null }[];
}
export class ActivityAuthError extends Error {}
interface Result {
  errors?: { type?: string; path?: (string | number)[] }[];
  data: {
    organization: {
      repositories: {
        totalCount: number;
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: Node[];
      };
    };
  };
}
export async function refreshActivity(store: Store, token: string, request: typeof fetch = fetch) {
  // Workers supports manual redirects. Reject 3xx below without forwarding credentials.
  const init = { signal: AbortSignal.timeout(12000), redirect: 'manual' as const };
  async function queryActivity(checks: boolean, after: string | null) {
    const response = await request('https://api.github.com/graphql', {
      ...init,
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': 'application/json',
        'user-agent': 'the40thieves.dev activity',
      },
      body: JSON.stringify({ query, variables: { checks, after } }),
    });
    if (response.status === 401) throw new ActivityAuthError('Activity source HTTP 401');
    if (!response.ok) throw new Error('Activity source HTTP ' + String(response.status));
    return response.json<Result>();
  }
  async function readRepositories() {
    const nodes: Node[] = [];
    let after: string | null = null;
    let checks = true;
    for (;;) {
      let result = await queryActivity(checks, after);
      // Never cache a partial response. Retry without optional checks if access is restricted.
      if (
        checks &&
        result.errors?.length &&
        result.errors.every((e) => e.type === 'FORBIDDEN' && e.path?.includes('statusCheckRollup'))
      ) {
        checks = false;
        result = await queryActivity(false, after);
      }
      if (result.errors?.length) throw new Error('Incomplete GitHub response');
      const page = result.data.organization.repositories;
      nodes.push(...page.nodes);
      if (!page.pageInfo.hasNextPage) {
        if (nodes.length !== page.totalCount) throw new Error('Incomplete public catalog');
        return nodes;
      }
      if (
        !page.pageInfo.endCursor ||
        after === page.pageInfo.endCursor ||
        !page.nodes.length ||
        nodes.length >= page.totalCount
      )
        throw new Error('Invalid catalog cursor');
      after = page.pageInfo.endCursor;
    }
  }
  const [site, nodes] = await Promise.all([
    request('https://the40thieves.dev/manifest.json', init),
    readRepositories(),
  ]);
  if (!site.ok) throw new Error('Catalog unavailable');
  const catalog = await site.json<Catalog>();
  const published = catalog.projects.filter((p) => p.listed && p.page);
  const listed = new Set(published.map((p) => p.repo));
  const current = nodes.flatMap((n) => {
    if (!n.defaultBranchRef || n.repositoryTopics.nodes.some((t) => t.topic.name === 'hub-exclude'))
      return [];
    // Mirror the hub's latestRelease fields exactly for the shared fingerprint.
    const release = n.latestRelease;
    return [
      {
        url: n.url,
        head: { sha: n.defaultBranchRef.target.oid },
        topics: n.repositoryTopics.nodes.map((t) => t.topic.name),
        description: n.description,
        homepage: n.homepageUrl,
        release: release
          ? {
              tag: release.tagName,
              name: release.name,
              published_at: release.publishedAt,
              body: release.description,
              prerelease: release.isPrerelease,
            }
          : null,
      },
    ];
  });
  // A repository with no commits is still public. The hub omits it from its
  // build, but its lack of activity should not force an urgent withdrawal.
  const publicUrls = new Set(
    nodes
      .filter((n) => !n.repositoryTopics.nodes.some((t) => t.topic.name === 'hub-exclude'))
      .map((n) => n.url),
  );
  const rows = [];
  for (const n of nodes) {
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
  return {
    repositories: repositoryRevision(current),
    slugs: new Set(published.map((p) => p.slug)),
    removed: published.some((p) => !publicUrls.has(p.repo)),
  };
}
