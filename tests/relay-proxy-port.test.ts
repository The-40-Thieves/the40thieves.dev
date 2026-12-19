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

it('passes the selected port to the local relay check and preserves its failure gates', () => {
  const workflow = parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
    jobs: Record<
      string,
      { steps: { id?: string; run?: string; uses?: string; with?: Record<string, string> }[] }
    >;
  };
  const steps = workflow.jobs['relay-zap']?.steps ?? [];
  const probe = steps.findIndex((s) => s.id === 'proxy');
  const scan = steps.findIndex((s) => s.uses?.startsWith('zaproxy/action-api-scan@'));
  expect(probe).toBeGreaterThanOrEqual(0);
  expect(probe).toBeLessThan(scan);
  expect(steps[probe]?.run).toContain('node scripts/relay-proxy-port.ts');
  expect(steps[probe]?.run).toContain('port=$port');
  expect(steps[scan]?.with?.cmd_options).toContain(
    '-P ${{ steps.proxy.outputs.port }} -O http://127.0.0.1:8795',
  );
  const gates = steps
    .slice(scan + 1)
    .map((s) => s.run)
    .join('\n');
  expect(gates).toContain('test -s report_json.json');
  expect(gates).toContain('riskcode|tostring');
  expect(gates).toContain('if [ "$count" -lt 20 ]');
});
