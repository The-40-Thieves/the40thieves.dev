import { beforeEach, expect, test } from 'vitest';

import { DATA_TTL_MS, DataError, loadData, MANIFEST_KEY, resetDataCache } from '../src/data.ts';
import { FakeKv, fixture, loadedKv } from './fake-kv.ts';

beforeEach(resetDataCache);

test('only completed reads are shared and an older read cannot replace a newer snapshot', async () => {
  const first = Promise.withResolvers<string | null>();
  const slow = loadedKv();
  const get = slow.get.bind(slow);
  slow.get = (key) => (key === MANIFEST_KEY ? first.promise : get(key));
  const older = loadData(slow, 0);
  const kv = loadedKv();
  const newer = loadData(kv, 1);
  try {
    expect(kv.reads).toContain(MANIFEST_KEY);
    await newer;
  } finally {
    first.resolve(fixture('manifest.json'));
    await older;
  }
  const cached = await loadData(new FakeKv(), DATA_TTL_MS);
  expect(cached.manifest).toBe((await newer).manifest);
  await expect(loadData(new FakeKv(), DATA_TTL_MS + 1)).rejects.toBeInstanceOf(DataError);
  await expect(loadData(loadedKv(), DATA_TTL_MS + 2)).resolves.toHaveProperty('docs');
});

test('guide lookups use their own request until resolved passages are available', async () => {
  const kv = loadedKv();
  const a = await loadData(kv);
  const other = loadedKv();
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
