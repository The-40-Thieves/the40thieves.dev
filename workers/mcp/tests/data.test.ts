import { beforeEach, expect, test } from 'vitest';

import { DATA_TTL_MS, DataError, loadData, MANIFEST_KEY, resetDataCache } from '../src/data.ts';
import { FakeKv, fixture, loadedKv } from './fake-kv.ts';

beforeEach(resetDataCache);

test.each([0, 1])(
  'a late read cannot replace a newer snapshot started %i ms later',
  async (delay) => {
    const first = Promise.withResolvers<string | null>();
    const slow = loadedKv();
    const get = slow.get.bind(slow);
    slow.get = (key) => (key === MANIFEST_KEY ? first.promise : get(key));
    const older = loadData(slow, 0);
    const kv = loadedKv();
    const newer = loadData(kv, delay);
    try {
      expect(kv.reads).toContain(MANIFEST_KEY);
      await newer;
    } finally {
      first.resolve(fixture('manifest.json'));
      await older;
    }
    const cached = await loadData(new FakeKv(), DATA_TTL_MS + delay - 1);
    expect(cached.manifest).toBe((await newer).manifest);
    await expect(loadData(new FakeKv(), DATA_TTL_MS + delay)).rejects.toBeInstanceOf(DataError);
    await expect(loadData(loadedKv(), DATA_TTL_MS + 2)).resolves.toHaveProperty('docs');
  },
);

test('the later refresh wins when both start in the same millisecond and finish in order', async () => {
  const a = loadData(loadedKv(), 0);
  const second = Promise.withResolvers<string | null>();
  const kv = loadedKv();
  const get = kv.get.bind(kv);
  kv.get = (key) => (key === MANIFEST_KEY ? second.promise : get(key));
  const b = loadData(kv, 0);
  const first = await a;
  second.resolve(fixture('manifest.json'));
  const latest = await b;
  expect(latest.manifest).not.toBe(first.manifest);
  expect((await loadData(new FakeKv(), 1)).manifest).toBe(latest.manifest);
});

test('guide lookups use their own request until resolved passages are available', async () => {
  const kv = loadedKv();
  const a = await loadData(kv);
  const other = loadedKv().set(
    'guide-passages.json',
    JSON.stringify({ generated_at: a.manifest.generated_at, pages: [] }),
  );
  const b = await loadData(other);
  const first = Promise.withResolvers<string | null>();
  kv.get = () => first.promise;
  const stalled = a.evidence?.();
  try {
    const next = b.evidence?.();
    expect(other.reads).toEqual(['guide-passages.json']);
    await expect(next).resolves.toEqual([]);
    await b.evidence?.();
    expect(other.reads).toHaveLength(1);
  } finally {
    first.resolve(null);
    await stalled;
  }
});
