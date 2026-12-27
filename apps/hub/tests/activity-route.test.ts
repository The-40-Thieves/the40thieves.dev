import { afterEach, expect, test, vi } from 'vitest';
import { GET } from '../src/pages/activity.json.ts';

const now = Date.parse('2026-12-10T13:00:00Z');
const at = (age: number) => new Date(now - age).toISOString();
async function proxy(data: unknown, status = 200) {
  vi.spyOn(Date, 'now').mockReturnValue(now);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data, { status })));
  return GET();
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('the proxy caps browser cache lifetime at the snapshot expiry', async () => {
  const data = { at: at(885000), rows: [{ repo: 'example' }] };
  const response = await proxy(data);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('public, max-age=15');
  expect(response.headers.get('content-signal')).toBe('ai-train=yes, search=yes, ai-input=yes');
  expect(await response.json()).toEqual(data);
});
test.each([at(900000), at(-61000), 'invalid'])(
  'the availability probe rejects stale or invalid activity at %s',
  async (timestamp) => {
    const res = await proxy({ at: timestamp, rows: [{}] });
    expect(res.status).toBe(204);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.has('content-signal')).toBe(false);
  },
);
test('empty snapshots and upstream failures keep build-time content', async () => {
  expect((await proxy(null)).status).toBe(204);
  expect((await proxy({ at: at(0), rows: 'invalid' })).status).toBe(204);
  expect((await proxy({ at: at(0), rows: [] })).status).toBe(204);
  expect((await proxy({}, 503)).status).toBe(204);
});
