import { expect, test } from 'vitest';
import { checkHistory } from '../scripts/check-uptime-history.ts';

const now = Date.parse('2026-12-21T12:00:00Z');
const good = {
  id: 10,
  event: 'repository_dispatch',
  head_branch: 'main',
  status: 'completed',
  conclusion: 'success',
  created_at: new Date(now - 60000).toISOString(),
};
const pending = { ...good, id: 11, status: 'in_progress', conclusion: null };
const failed = { ...good, id: 9, conclusion: 'failure' };

const check = (...runs: unknown[]) =>
  checkHistory(
    'fake',
    (url, options) => {
      expect(url).toContain('/uptime.yml/runs?event=repository_dispatch&branch=main');
      expect(options?.redirect).toBe('error');
      expect(options?.signal).toBeDefined();
      return Promise.resolve(Response.json({ workflow_runs: runs }));
    },
    () => now,
  );

test('only completed automatic checks on main can recover a failed check', async () => {
  await expect(
    check(
      failed,
      pending,
      { ...good, event: 'workflow_dispatch' },
      { ...good, head_branch: 'other' },
    ),
  ).rejects.toThrow('runs/9');
  await expect(check(pending, good, failed)).resolves.toBeUndefined();
  await expect(check({ ...good, conclusion: 'cancelled' })).rejects.toThrow('without a verdict');
});

test('a missing, stalled or overdue probe cannot pass', async () => {
  await expect(check()).rejects.toThrow('No recent completed');
  await expect(check(pending)).rejects.toThrow('No recent completed');
  await expect(
    check(pending, { ...good, created_at: new Date(now - 45 * 60000).toISOString() }),
  ).rejects.toThrow('No recent completed');
});

test('unreadable history is distinct from a missed probe', async () => {
  await expect(
    checkHistory('fake', () => Promise.resolve(new Response('private', { status: 403 }))),
  ).rejects.toThrow(/^Uptime history request failed with HTTP 403$/);
  await expect(checkHistory('fake', () => Promise.resolve(Response.json({})))).rejects.toThrow(
    'Invalid uptime history',
  );
  await expect(check(good, { ...failed, created_at: 'invalid' })).rejects.toThrow(
    'Invalid completed',
  );
  await expect(check(good, { ...failed, conclusion: null })).rejects.toThrow('Invalid completed');
});
