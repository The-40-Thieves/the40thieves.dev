import { test, expect } from 'vitest';
import { Ajv } from 'ajv';
import worker from '../workers/sandbox/src/index.ts';
import schema from '../workers/sandbox/public/contract/v1.schema.json' with { type: 'json' };
import { auditUrl } from '../scripts/audit-headers.ts';
import { loadPolicy } from '../scripts/lib/policy.ts';
import { readFileSync } from 'node:fs';
import { shellSource } from '../scripts/codecalc-shell.ts';

test('offline assets match the release digests (node scripts/codecalc-shell.ts)', () => {
  expect(readFileSync('workers/sandbox/public/codecalc/sw.js', 'utf8')).toBe(shellSource());
});

const origin = 'https://sandbox.the40thieves.dev';

test('v1 accepts only the fixed status and theme tokens', () => {
  const valid = new Ajv().compile(schema);
  for (const token of ['v1:dark', 'v1:light', 'v1:ready']) expect(valid(token)).toBe(true);
  for (const other of [
    'v2:ready',
    'v1:light:secret',
    'anything',
    ['v1:dark'],
    { type: 'v1:ready', key: 'fixture' },
    null,
    123,
  ])
    expect(valid(other)).toBe(false);
});

test('the sandbox policy covers assets, redirects, errors and denied methods', async () => {
  for (const status of [200, 301, 404, 405, 503]) {
    const request = new Request(origin + '/codecalc/?discard=true', {
      method: status === 405 ? 'POST' : 'GET',
      headers: { cookie: 'omit', authorization: 'omit' },
    });
    let calls = 0;
    const response = await worker.fetch(request, {
      ASSETS: {
        fetch(input) {
          calls++;
          if (status === 503) throw new Error('fixture failure');
          expect(input.url).toBe(origin + '/codecalc/');
          expect([...input.headers]).toEqual([]);
          return Promise.resolve(
            new Response('asset', {
              status,
              headers: {
                'set-cookie': 'discard=yes',
                'content-type': 'text/html',
                'x-frame-options': 'DENY',
              },
            }),
          );
        },
      },
    });
    expect(calls).toBe(status === 405 ? 0 : 1);
    expect(
      await auditUrl(loadPolicy(), origin, ['/codecalc/=' + String(status)], 'sandbox', () =>
        Promise.resolve(response),
      ),
    ).toEqual([]);
    expect(response.headers.get('content-security-policy')).toContain(
      'frame-ancestors https://the40thieves.dev; sandbox allow-scripts allow-same-origin',
    );
    expect(response.headers.has('set-cookie')).toBe(false);
  }
});

test('header audit rejects even a cookie on an error and isolation on the hub', async () => {
  for (const [cls, name] of [
    ['sandbox', 'Set-Cookie'],
    ['static', 'Cross-Origin-Opener-Policy'],
    ['ssr', 'Origin-Agent-Cluster'],
    ['static', 'Cross-Origin-Embedder-Policy'],
  ] as const) {
    const findings = await auditUrl(loadPolicy(), origin, ['/nope=404'], cls, () =>
      Promise.resolve(new Response(null, { status: 404, headers: { [name]: 'sensitive' } })),
    );
    expect(findings).toContainEqual(
      expect.objectContaining({ header: name, expected: 'absent', actual: 'present' }),
    );
  }
});
