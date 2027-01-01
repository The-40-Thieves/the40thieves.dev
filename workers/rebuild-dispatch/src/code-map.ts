import { claimNonce, releaseNonce } from './dispatch.ts';
import { verifyGitHubSignature } from './signatures.ts';
import type { Store } from './store.ts';

/**
 * `/code-map`: a push to any repository's default branch asks the private code-map repository to
 * reindex that one repository. Deliveries can come from private repositories, so a log line never
 * carries a repository name. The route has its own secret: a sender here cannot start a rebuild.
 */

export const CODE_MAP_ROUTE = 'code-map';

/** Sends `repository_dispatch` with the repository's `owner/name`. */
export type Reindex = (repo: string) => Promise<void>;

/**
 * Every three hours, at 01:23, 04:23 and so on (UTC), the code-map repository checks all of its
 * repositories. That catches a missed push and a new repository. GitHub's own timer starts hours late.
 */
export function isFullCheck(scheduledTime: number): boolean {
  const at = new Date(scheduledTime);
  return at.getUTCHours() % 3 === 1 && at.getUTCMinutes() === 23;
}

export interface CodeMapDeps {
  store: Store;
  reindex: Reindex;
  log: (entry: Record<string, unknown>) => void;
}

type Dict = Record<string, unknown>;

function isDict(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The repository to reindex, or null when the push changes nothing in the map. */
export function pushedRepository(event: string, payload: unknown, self?: string): string | null {
  if (event !== 'push' || !isDict(payload) || payload['deleted'] === true) return null;
  const repository = payload['repository'];
  if (!isDict(repository) || repository['fork'] === true) return null;
  const fullName = repository['full_name'];
  const branch = repository['default_branch'];
  if (typeof fullName !== 'string' || typeof branch !== 'string') return null;
  if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) return null;
  if (payload['ref'] !== `refs/heads/${branch}`) return null;
  return fullName.toLowerCase() === self?.toLowerCase() ? null : fullName;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

/** `body` has already passed the size limit. */
export async function handleCodeMap(
  request: Request,
  body: string,
  secret: string,
  self: string | undefined,
  deps: CodeMapDeps,
): Promise<Response> {
  const route = CODE_MAP_ROUTE;
  const delivery = request.headers.get('x-github-delivery');
  const event = request.headers.get('x-github-event');
  if (!delivery || !event) return json(400, { error: 'missing delivery headers' });
  if (!(await verifyGitHubSignature(secret, body, request.headers.get('x-hub-signature-256')))) {
    deps.log({ route, delivery, event, reason: 'bad-signature' });
    return json(401, { error: 'bad signature' });
  }
  const repo = pushedRepository(event, parseJson(body), self);
  if (repo === null) return new Response(null, { status: 204 });
  if (!(await claimNonce(deps.store, route, delivery))) {
    deps.log({ route, delivery, event, reason: 'replay' });
    return json(409, { status: 'replay' });
  }
  try {
    await deps.reindex(repo);
  } catch {
    // The error is not logged: it could name the repository. A redelivery can try again.
    await releaseNonce(deps.store, route, delivery);
    deps.log({ route, delivery, event, reason: 'dispatch-failed' });
    return json(502, { error: 'dispatch failed' });
  }
  deps.log({ route, delivery, event, status: 'dispatched' });
  return json(202, { status: 'dispatched' });
}
