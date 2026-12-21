import { expect, test, vi } from 'vitest';

import { writeLog } from '../src/log.ts';

test('tag 4xx responses on the existing log line without counting outages or successes', () => {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  try {
    for (const status of [0, 200, 399, 400, 401, 403, 404, 429, 499, 500, 503]) {
      const entry = { route: 'fetch' as const, outcome: 'complete', status, ms: 12 };
      writeLog(entry);
      const line: unknown = spy.mock.lastCall?.[0];
      expect(JSON.parse(String(line))).toStrictEqual({
        ...entry,
        at: expect.any(String) as unknown,
        ...([400, 401, 403, 404, 429, 499].includes(status) ? { event: 'relay_4xx' } : {}),
      });
    }
    expect(spy).toHaveBeenCalledTimes(11);
  } finally {
    spy.mockRestore();
  }
});
