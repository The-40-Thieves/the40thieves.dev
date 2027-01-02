import { expect, test, vi } from 'vitest';
import { writeLog } from '../src/log.ts';

// Local rehearsal of the runbook threshold. No network or delivery credentials.
const minute = 60_000;
const policy = {
  event: 'relay_4xx',
  interval: 5 * minute,
  window: 15 * minute,
  threshold: 30,
} as const;
type Marker = { at: string; event?: string; status: number };
type Notice = {
  event: typeof policy.event;
  change: 'open' | 'recovered';
  count: number;
  end: string;
};

function monitor(deliver: (notice: Notice) => void) {
  let firing = false;
  return (markers: Marker[], end: number) => {
    const count = markers.filter((line) => {
      const time = Date.parse(line.at);
      return (
        line.event === policy.event &&
        line.status >= 400 &&
        line.status < 500 &&
        time >= end - policy.window &&
        time < end
      );
    }).length;
    const next = count >= policy.threshold;
    if (next !== firing) {
      deliver({
        event: policy.event,
        change: next ? 'open' : 'recovered',
        count,
        end: new Date(end).toISOString(),
      });
      firing = next;
    }
    return count;
  };
}

test('relay 4xx drill uses aggregate-only transitions and recovers after the window', () => {
  const start = Date.parse('2026-12-30T12:00:00Z');
  const sink: Notice[] = [];
  const observe = monitor((n) => sink.push(n));
  const events: Marker[] = [];
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.useFakeTimers();
  try {
    function emit(at: number, status: number) {
      vi.setSystemTime(at);
      writeLog({
        route: 'fetch',
        status,
        ms: 12,
        outcome: status === 429 ? 'rate_limited' : 'complete',
      });
      const line = JSON.parse(String(log.mock.lastCall?.[0])) as Marker;
      events.push(line);
    }
    emit(start - policy.window - 1, 429);
    emit(start - 1, 503);
    emit(start - 1, 200);
    for (let i = 0; i < 29; i++) emit(start - 1, 429);
    emit(start, 403);
    expect(observe(events, start)).toBe(29);
    expect(sink).toHaveLength(0);
    expect(observe(events, start + policy.interval)).toBe(30);
    expect(observe(events, start + 2 * policy.interval)).toBe(30);
    expect(observe(events, start + 3 * policy.interval)).toBe(1);
    expect(observe(events, start + 4 * policy.interval)).toBe(0);
    expect(sink).toEqual([
      { event: 'relay_4xx', change: 'open', count: 30, end: '2026-12-30T12:05:00.000Z' },
      { event: 'relay_4xx', change: 'recovered', count: 1, end: '2026-12-30T12:15:00.000Z' },
    ]);
  } finally {
    vi.useRealTimers();
    log.mockRestore();
  }
});

test('failed local delivery remains pending for the next interval', () => {
  const end = Date.parse('2026-12-30T13:00:00Z');
  const markers = Array.from({ length: 30 }, () => ({
    at: new Date(end - 1).toISOString(),
    event: policy.event,
    status: 403,
  }));
  const deliver = vi.fn<(n: Notice) => void>().mockImplementationOnce(() => {
    throw Error('local destination unavailable');
  });
  const observe = monitor(deliver);
  expect(() => observe(markers, end)).toThrow('local destination unavailable');
  expect(observe(markers, end + policy.interval)).toBe(30);
  expect(observe(markers, end + 2 * policy.interval)).toBe(30);
  expect(deliver).toHaveBeenCalledTimes(2);
});
