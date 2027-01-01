import {
  createInstallationTokenProvider,
  type InstallationTokenProvider,
} from '@the40thieves/github';

import { ActivityAuthError, refreshActivity } from './activity.ts';
import { isFullCheck } from './code-map.ts';
import {
  createEventSender,
  createGitHubDispatcher,
  flushPending,
  type Dispatch,
} from './dispatch.ts';
import { handleRequest, type HandlerEnv } from './handler.ts';
import { claimPublication } from './publication-claim.ts';
import { reconcile } from './reconcile.ts';
import type { Store } from './store.ts';
export { PublicationClaim } from './publication-claim.ts';

/**
 * `rebuild-dispatch` (P2-09): the Worker behind hooks.the40thieves.dev.
 *
 * A verified GitHub or Sanity webhook becomes one `repository_dispatch` of type `rebuild` on
 * the hub repository, sent as the App installation. Signatures, replay protection, the event
 * filter and the debounce live in the pure modules beside this file; this file only wires
 * bindings to them.
 */
export interface Env extends HandlerEnv {
  REBUILD_KV: KVNamespace;
  PUBLICATION_CLAIM: DurableObjectNamespace;
  /** Public identifiers, set as vars. */
  GH_APP_ID?: string | undefined;
  GH_APP_INSTALLATION_ID?: string | undefined;
  DISPATCH_OWNER?: string | undefined;
  DISPATCH_REPO?: string | undefined;
  /** The App's PEM private key, a Worker secret. */
  GH_APP_PRIVATE_KEY?: string | undefined;
}

function log(entry: Record<string, unknown>): void {
  console.log(JSON.stringify({ at: new Date().toISOString(), ...entry }));
}

/** One token provider per isolate: the fifty-minute cache survives across requests. */
let provider: InstallationTokenProvider | undefined;

function sender(env: Env): Dispatch {
  const { GH_APP_ID, GH_APP_INSTALLATION_ID, GH_APP_PRIVATE_KEY, DISPATCH_OWNER, DISPATCH_REPO } =
    env;
  if (!GH_APP_ID || !GH_APP_INSTALLATION_ID || !GH_APP_PRIVATE_KEY) {
    return () => Promise.reject(new Error('GitHub App credentials are not configured'));
  }
  if (!DISPATCH_OWNER || !DISPATCH_REPO) {
    return () => Promise.reject(new Error('dispatch target is not configured'));
  }
  const tokens = (provider ??= createInstallationTokenProvider({
    credentials: { appId: GH_APP_ID, privateKey: GH_APP_PRIVATE_KEY },
    installationId: Number(GH_APP_INSTALLATION_ID),
    // The narrowest grant that can send repository_dispatch: this repository, Contents write.
    scope: { repositories: [DISPATCH_REPO], permissions: { contents: 'write' } },
  }));
  const dispatch = createGitHubDispatcher({
    owner: DISPATCH_OWNER,
    repo: DISPATCH_REPO,
    token: () => tokens.get(),
  });
  return async (trigger) => {
    try {
      await dispatch(trigger);
    } catch (error) {
      // A rejected token is dropped so the next delivery mints a fresh one.
      if (String(error).includes('HTTP 401')) tokens.invalidate();
      throw error;
    }
  };
}

let codeMapProvider: InstallationTokenProvider | undefined;

/** Sends an event to the private code-map repository: `push` for one repository, `all` for every one. */
function codeMapSender(env: Env): ReturnType<typeof createEventSender> {
  const { GH_APP_ID, GH_APP_INSTALLATION_ID, GH_APP_PRIVATE_KEY, DISPATCH_OWNER, CODE_MAP_REPO } =
    env;
  if (
    !GH_APP_ID ||
    !GH_APP_INSTALLATION_ID ||
    !GH_APP_PRIVATE_KEY ||
    !DISPATCH_OWNER ||
    !CODE_MAP_REPO
  ) {
    return () => Promise.reject(new Error('code-map dispatch is not configured'));
  }
  // Its own token: the rebuild token cannot reach code-map, and this one cannot reach the hub.
  const tokens = (codeMapProvider ??= createInstallationTokenProvider({
    credentials: { appId: GH_APP_ID, privateKey: GH_APP_PRIVATE_KEY },
    installationId: Number(GH_APP_INSTALLATION_ID),
    scope: { repositories: [CODE_MAP_REPO], permissions: { contents: 'write' } },
  }));
  const sendEvent = createEventSender({
    owner: DISPATCH_OWNER,
    repo: CODE_MAP_REPO,
    token: () => tokens.get(),
  });
  return async (eventType, payload) => {
    try {
      await sendEvent(eventType, payload);
    } catch (error) {
      if (String(error).includes('HTTP 401')) tokens.invalidate();
      throw error;
    }
  };
}

/** Use the timer's scheduled time even if the invocation arrives late. */
export async function runScheduled(
  scheduledTime: number,
  store: Store,
  send: Dispatch,
): Promise<void> {
  const scheduled = new Date(scheduledTime);
  const flush = flushPending(store, send).then((status) => {
    if (status !== 'idle') log({ cron: 'flush', status });
  });
  if (scheduled.getUTCMinutes() % 15 !== 7) return flush;

  // An uptime tick never takes a rebuild lock. Finish both tasks before reporting failure.
  const scheduledAt = scheduled.toISOString();
  const uptime = send({ source: 'timer', scheduledAt }).then(() => {
    log({ cron: 'site-uptime', scheduledAt, status: 'dispatched' });
  });
  const results = await Promise.allSettled([flush, uptime]);
  for (const result of results) {
    if (result.status === 'rejected') throw result.reason;
  }
}

async function checkCodeMap(env: Env): Promise<void> {
  try {
    await codeMapSender(env)('all', {});
  } catch (error) {
    log({ cron: 'code-map', status: 'failed' });
    throw error;
  }
  log({ cron: 'code-map', status: 'dispatched' });
}

let reader: InstallationTokenProvider | undefined;
function activityReader(env: Env) {
  const { GH_APP_ID, GH_APP_INSTALLATION_ID, GH_APP_PRIVATE_KEY, DISPATCH_REPO } = env;
  if (!GH_APP_ID || !GH_APP_INSTALLATION_ID || !GH_APP_PRIVATE_KEY || !DISPATCH_REPO)
    throw new Error('Missing activity reader credentials');
  return (reader ??= createInstallationTokenProvider({
    credentials: { appId: GH_APP_ID, privateKey: GH_APP_PRIVATE_KEY },
    installationId: Number(GH_APP_INSTALLATION_ID),
    scope: { repositories: [DISPATCH_REPO], permissions: { contents: 'read', metadata: 'read' } },
  }));
}
async function refresh(env: Env, scheduledTime: number) {
  let catalog;
  try {
    catalog = await refreshActivity(env.REBUILD_KV, await activityReader(env).get());
  } catch (error) {
    log({ cron: 'github-activity', status: 'failed' });
    if (error instanceof ActivityAuthError) reader?.invalidate();
    throw error;
  }
  log({ cron: 'github-activity', status: 'refreshed' });
  if (new Date(scheduledTime).getUTCMinutes() % 15 !== 5) return;
  try {
    if (!(await claimPublication(env.PUBLICATION_CLAIM, scheduledTime))) {
      log({ cron: 'publication', status: 'already-claimed' });
      return;
    }
    const status = await reconcile(env.REBUILD_KV, catalog, scheduledTime, sender(env));
    log({ cron: 'publication', ...status });
  } catch (error) {
    log({ cron: 'publication', status: 'failed' });
    throw error;
  }
}
export default {
  fetch(request, env): Promise<Response> {
    return handleRequest(request, env, {
      store: env.REBUILD_KV,
      send: sender(env),
      reindex: (repo) => codeMapSender(env)('push', { repo }),
      now: Date.now,
      log,
    });
  },
  scheduled(controller, env, ctx): Promise<void> {
    if (new Date(controller.scheduledTime).getUTCMinutes() % 5 === 0)
      ctx.waitUntil(refresh(env, controller.scheduledTime));
    if (isFullCheck(controller.scheduledTime)) ctx.waitUntil(checkCodeMap(env));
    return runScheduled(controller.scheduledTime, env.REBUILD_KV, sender(env));
  },
} satisfies ExportedHandler<Env>;
