import { StatsigClient } from '@statsig/js-client';
import { STATSIG_INITIALIZE, statsigKey } from '../lib/statsig.ts';
import { newViewId } from './vitals.ts';

/** For future opt-in experiments. Never use a remote gate for accessibility. */
export async function evaluateStatsigGate(
  key: string,
  gate: string,
  allowed: () => boolean,
): Promise<boolean | undefined> {
  if (!statsigKey(key) || !allowed()) return;
  const userID = newViewId();
  if (!userID) return;
  const client = new StatsigClient(
    key,
    { userID },
    {
      loggingEnabled: 'disabled',
      disableStableID: true,
      disableStorage: true,
      enableCookies: false,
      includeCurrentPageUrlWithEvents: false,
      networkConfig: {
        initializeUrl: STATSIG_INITIALIZE,
        initializeFallbackUrls: [],
        networkTimeoutMs: 3000,
        async networkOverrideFunc(url, args) {
          if (!allowed() || url.split('?')[0] !== STATSIG_INITIALIZE) {
            return new Response(null, { status: 403 });
          }
          return fetch(url, {
            ...args,
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error',
          });
        },
      },
    },
  );
  try {
    const result = await client.initializeAsync();
    if (!result.success || !allowed()) return;
    return client.checkGate(gate);
  } finally {
    // These decisions last for one view. No SDK timers or event queue are needed afterwards.
    await client.shutdown();
  }
}
