import { afterEach, expect, it, vi } from 'vitest';
import { STATSIG_INITIALIZE, statsigKey } from '../src/lib/statsig.ts';
import { evaluateStatsigGate } from '../src/scripts/statsig.ts';

afterEach(() => vi.unstubAllGlobals());

it('only accepts client keys and skips initialization when tracking is disallowed', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  for (const key of [undefined, '', 'secret-example', 'console-example', 'client-', 'client-a b']) {
    expect(statsigKey(key)).toBeUndefined();
  }
  await evaluateStatsigGate('client-local-test', 'test_only', () => false);
  await evaluateStatsigGate('secret-example', 'test_only', () => true);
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
  await expect(evaluateStatsigGate('client-offline-test', 'test_only', () => true)).resolves.toBe(
    false,
  );
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(url.split('?')[0]).toBe(STATSIG_INITIALIZE);
  expect(options).toMatchObject({
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
});
