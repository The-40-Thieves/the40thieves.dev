import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';

import { expect, it } from 'vitest';
import { parse } from 'yaml';

import { relayProxyPort } from '../scripts/relay-proxy-port.ts';

it('skips a busy port, releases the chosen one and fails when all are busy', async () => {
  const first = await relayProxyPort();
  const busy = createServer().listen(first, '127.0.0.1');
  await once(busy, 'listening');
  try {
    const next = await relayProxyPort(first, first + 16);
    expect(next).toBeGreaterThan(first);
    expect(await relayProxyPort(next, next)).toBe(next);
    await expect(relayProxyPort(first, first)).rejects.toThrow('No free loopback port');
  } finally {
    await busy[Symbol.asyncDispose]();
  }
});

interface Gate {
  'continue-on-error'?: boolean | string;
  if?: string;
}

interface Step extends Gate {
  id?: string;
  run?: string;
  uses?: string;
  with?: Record<string, string>;
}

it('passes the selected port to the local relay check and preserves its failure gates', () => {
  const workflow = parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
    jobs: { 'relay-zap': Gate & { steps: Step[] } };
  };
  const job = workflow.jobs['relay-zap'];
  const { steps } = job;
  const probe = steps.findIndex((s) => s.id === 'proxy');
  const scan = steps.findIndex((s) => s.uses?.startsWith('zaproxy/action-api-scan@'));
  expect(probe).toBeGreaterThanOrEqual(0);
  expect(probe).toBeLessThan(scan);
  expect(steps[probe]?.run).toContain('node scripts/relay-proxy-port.ts');
  expect(steps[probe]?.run).toContain('port=$port');
  expect(steps[scan]?.with?.cmd_options).toContain(
    '-P ${{ steps.proxy.outputs.port }} -O http://127.0.0.1:8795',
  );
  const report = steps[scan + 1];
  const upstream = steps[scan + 2];
  // A late bind error, a failed scan or either failed gate must still block deployment.
  for (const gate of [job, steps[probe], steps[scan], report, upstream]) {
    expect(gate).toBeDefined();
    expect(gate?.['continue-on-error'] ?? false).toBe(false);
    expect(gate?.if).toBeUndefined();
  }
  expect(report?.run?.split('\n')[0]).toBe('test -s report_json.json');
  expect(report?.run?.trim().split('\n').at(-1)).toBe(
    `jq -e '[.site[]?.alerts[]? | select((.riskcode|tostring) == "3")] | length == 0' report_json.json`,
  );
  expect(upstream?.run?.trim()).toMatch(
    /if \[ "\$count" -lt 20 \]; then\n +echo [^\n]+\n +exit 1\nfi$/,
  );
});
