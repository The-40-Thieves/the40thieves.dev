import { describe, expect, it } from 'vitest';

import { prepareNotification } from '../scripts/uptime-notification.ts';

const now = Date.parse('2026-12-18T20:30:00Z');
const failure = {
  id: 1,
  event: 'repository_dispatch',
  head_branch: 'main',
  created_at: '2026-12-18T20:07:00Z',
  conclusion: 'failure',
};
const success = { ...failure, id: 2, created_at: '2026-12-18T20:22:00Z', conclusion: 'success' };
const pending = { ...success, conclusion: null };

describe('offline uptime notifications', () => {
  it('ignores manual tests and other branches, even when newer', () => {
    const runs = [
      failure,
      { ...success, event: 'workflow_dispatch' },
      { ...success, head_branch: 'other' },
    ];
    expect(prepareNotification(runs, now, null)?.url).toMatch(/actions\/runs\/1$/);
    expect(prepareNotification([failure, pending], now, 'failed')).toBeNull();
  });
  it('deduplicates a continuing incident and prepares recovery only on success', () => {
    expect(prepareNotification([failure], now, null)?.incident).toBe('failed');
    expect(prepareNotification([pending], now, 'failed')).toBeNull();
    expect(prepareNotification([failure, success], now, 'failed')?.incident).toBeNull();
    expect(prepareNotification([success, failure], now, null)).toBeNull();
  });
  it('flags missing or stalled checks without treating them as site outages', () => {
    const later = Date.parse(failure.created_at) + 45 * 60000;
    expect(prepareNotification([], now, null)?.incident).toBe('overdue');
    expect(prepareNotification([failure, pending], later, null)?.incident).toBe('overdue');
    expect(prepareNotification([failure], later, 'overdue')).toBeNull();
    expect(prepareNotification([pending], later + 900000, null)?.incident).toBe('overdue');
    expect(prepareNotification([success], now, 'overdue')?.incident).toBeNull();
  });
  it('allows a run created during the history request and reports failures after a gap', () => {
    const fetched = { ...failure, created_at: new Date(now + 2000).toISOString() };
    expect(prepareNotification([fetched], now, 'overdue')?.incident).toBe('failed');
    const future = { ...success, created_at: new Date(now + 120000).toISOString() };
    expect(prepareNotification([future, failure], now, null)?.incident).toBe('failed');
    expect(prepareNotification([future], now, null)?.incident).toBe('overdue');
  });
  it.each(['cancelled', 'skipped'])('separates %s checks from probe failures', (conclusion) => {
    const runs = [{ ...success, conclusion }];
    expect(prepareNotification(runs, now, null)?.incident).toBe('incomplete');
    expect(prepareNotification(runs, now, 'incomplete')).toBeNull();
  });
  it('ignores malformed rows and rejects a malformed clock', () => {
    const invalid = { ...success, created_at: 'invalid' };
    expect(prepareNotification([invalid, failure], now, null)?.incident).toBe('failed');
    expect(() => prepareNotification([success], Number.NaN, null)).toThrow();
  });
});
