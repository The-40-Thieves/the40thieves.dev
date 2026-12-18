import {
  digest,
  docsHome,
  guideRevision,
  listedGuides,
  publicationUrl,
  readPublication,
  sitemapIds,
} from '../../../packages/manifest/src/publication.ts';
import { requestRebuild, type Send } from './dispatch.ts';
import type { Store } from './store.ts';

export const PUBLICATION_KEY = 'publication:v1';
const MINUTE = 60000;
interface Checkpoint {
  target: string;
  attempts: number;
  next: number;
}
interface Deployed {
  version: number;
  repositories: string;
  revision: string;
  verifiedAt: string;
  stale: boolean;
  pages: { id: string }[];
}
interface Catalog {
  repositories: string;
  slugs: Set<string>;
  removed: boolean;
}

class MissingSnapshot extends Error {}

async function read(url: string, request: typeof fetch) {
  const response = await request(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  if (response.status === 404 && url.startsWith(publicationUrl + '?')) throw new MissingSnapshot();
  if (!response.ok) throw new Error('Publication source HTTP ' + String(response.status));
  return response.text();
}

// Only the scheduled handler calls reconcile. Suppress overlapping ticks in the
// same isolate before any await. KV holds retry state across isolates, not a mutex.
const active = new WeakSet<Store>();
export async function reconcile(
  store: Store,
  catalog: Catalog,
  now: number,
  send: Send,
  request: typeof fetch = fetch,
) {
  if (active.has(store)) return { status: 'in-progress' };
  active.add(store);
  try {
    return await checkPublication(store, catalog, now, send, request);
  } finally {
    active.delete(store);
  }
}

/** Only a matching deployed artifact acknowledges a dispatch. A 204 from GitHub does not. */
async function checkPublication(
  store: Store,
  catalog: Catalog,
  now: number,
  send: Send,
  request: typeof fetch,
) {
  const suffix = '?check=' + String(now);
  const [snapshot, map, index, full] = await Promise.allSettled([
    read(publicationUrl + suffix, request),
    read(docsHome + 'sitemap.xml' + suffix, request).then(sitemapIds),
    read(docsHome + 'llms.txt' + suffix, request),
    read(docsHome + 'llms-full.txt' + suffix, request),
  ]);
  if (snapshot.status === 'rejected') {
    // The site and the Worker deploy in parallel on the first release.
    if (snapshot.reason instanceof MissingSnapshot)
      return { status: 'awaiting-snapshot', stale: true };
    throw snapshot.reason;
  }
  let deployed: Deployed | null;
  try {
    deployed = JSON.parse(snapshot.value) as Deployed | null;
  } catch (cause) {
    throw new Error('Invalid deployed publication JSON', { cause });
  }
  if (
    !deployed ||
    deployed.version !== 1 ||
    typeof deployed.stale !== 'boolean' ||
    !Array.isArray(deployed.pages) ||
    deployed.pages.some((page: { id?: unknown } | null) => typeof page?.id !== 'string') ||
    !/^[a-f0-9]{64}$/.test(deployed.revision) ||
    !/^[a-f0-9]{64}$/.test(deployed.repositories) ||
    !Number.isFinite(Date.parse(deployed.verifiedAt))
  )
    throw new Error('Invalid deployed publication');
  const ageSeconds = Math.max(0, Math.floor((now - Date.parse(deployed.verifiedAt)) / 1000));
  const { pages, visible } = readPublication(map, index, full);
  const revision = pages ? guideRevision(listedGuides(pages, catalog.slugs)) : undefined;
  const missing = visible && deployed.pages.some((p) => !visible.has(p.id));
  const urgent = catalog.removed || Boolean(missing);
  const info = { ageSeconds, revision: deployed.revision, stale: deployed.stale || !revision };
  const previous = await store.get(PUBLICATION_KEY);
  const old = previous ? (JSON.parse(previous) as Checkpoint) : null;
  if (
    !urgent &&
    catalog.repositories === deployed.repositories &&
    (!revision || (deployed.revision === revision && !deployed.stale))
  ) {
    // An outage interrupts confirmation of a new change, but cannot acknowledge
    // an attempted dispatch or reset its retry delay.
    if (old && (revision || !old.attempts)) await store.delete(PUBLICATION_KEY);
    return { ...info, status: revision ? 'current' : 'deferred' };
  }

  // The normal webhook build gets a full interval to finish. Withdrawals go first.
  // A repository change needs a build regardless of the docs feed. Keep its
  // identity stable through feed failures and recovery. Once the repository
  // deployment lands, any remaining guide change gets its own checkpoint.
  const pendingRepo = catalog.repositories !== deployed.repositories;
  const target = digest(
    JSON.stringify([catalog.repositories, pendingRepo || urgent ? null : revision, urgent]),
  );
  const state =
    old?.target === target ? old : { target, attempts: 0, next: urgent ? now : now + 15 * MINUTE };
  const persist = () => store.put(PUBLICATION_KEY, JSON.stringify(state), { expirationTtl: 86400 });
  if (now < state.next) {
    if (state !== old) await persist();
    return { ...info, status: state.attempts ? 'backoff' : 'confirming', retryAt: state.next };
  }
  state.next = now + Math.min(120, 30 * 2 ** state.attempts) * MINUTE;
  state.attempts++;
  await persist();
  const status = await requestRebuild(
    store,
    {
      source: 'github',
      event: 'publication.reconcile',
      subject: 'Public catalog ' + target.slice(0, 12),
    },
    send,
  );
  return { ...info, status, attempts: state.attempts, retryAt: state.next };
}
