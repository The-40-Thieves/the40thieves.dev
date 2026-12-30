import { afterEach, expect, it, vi } from 'vitest';
import { STATSIG_INITIALIZE, statsigKey } from '../src/lib/statsig.ts';
import { initializeStatsig } from '../src/scripts/statsig.ts';

afterEach(() => vi.unstubAllGlobals());

it('only accepts client keys and skips initialization when tracking is disallowed', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  for (const key of [undefined, '', 'secret-example', 'console-example', 'client-', 'client-a b']) {
    expect(statsigKey(key)).toBeUndefined();
  }
  await initializeStatsig('client-local-test', () => false);
  await initializeStatsig('secret-example', () => true);
  expect(request).not.toHaveBeenCalled();
});

it('initializes the actual client with an isolated response and sends no exposure logs', async () => {
  const request = vi
    .fn<(url: string, options: RequestInit) => Promise<Response>>()
    .mockResolvedValue(
      Response.json({
        has_updates: true,
        feature_gates: {},
        dynamic_configs: {},
        layer_configs: {},
        time: Date.now(),
      }),
    );
  vi.stubGlobal('fetch', request);
  const toggleAttribute = vi.fn();
  vi.stubGlobal('document', { documentElement: { toggleAttribute } });
  await initializeStatsig('client-offline-test', () => true);
  expect(toggleAttribute.mock.calls).toEqual([
    ['data-stronger-focus', false],
    ['data-search-marker', false],
  ]);
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(url.split('?')[0]).toBe(STATSIG_INITIALIZE);
  expect(options).toMatchObject({
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
});
