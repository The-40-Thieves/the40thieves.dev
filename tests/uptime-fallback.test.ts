import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';
import { parse } from 'yaml';

import { checks } from '../scripts/check-uptime.ts';

const workflow = parse(readFileSync('.github/workflows/uptime.yml', 'utf8')) as {
  jobs: { fallback: { permissions: object; if: string; steps: { run: string }[] } };
};
const fallback = workflow.jobs.fallback;
const script = fallback.steps[0]?.run.match(/<<'JS'[^\n]*\n([\s\S]+)\nJS\s*$/)?.[1];

function simulate(fail: boolean, malformed = false) {
  if (!script) throw new Error('Missing inline fallback');
  const mock = `
    globalThis.fetch = async (url, options) => {
      if (options.redirect !== 'manual' || !options.signal) throw Error('missing guard');
      if (${String(malformed)}) return new Response('{"status":"ok","ok":true}');
      if (${String(fail)}) {
        if (url.endsWith('/activity.json')) return new Response(null, {status: 204});
        if (url.includes('relay.')) return new Response('{"ok":true,"paused":true,"configured":true}');
        if (url.includes('hooks.')) throw Error('private exception');
        if (url.includes('docs.')) return new Response('private body', {status: 301});
      }
      return new Response(url.endsWith('healthz') || url.endsWith('.json')
        ? JSON.stringify({ ok:true, commit:'abc', generated_at:new Date().toISOString(), status:'ok', configured:true, paused:false, at:new Date().toISOString(), rows:[{repo:'example'}] })
        : '<html><link REL="canonical"\\n\\thref = "' + url + '"><main></main></html>');
    };
  `;
  const fast = script.replace(/await sleep\(5000\)/, 'await Promise.resolve()');
  expect(fast).not.toBe(script);
  return spawnSync(process.execPath, ['--input-type=module'], {
    input: mock + fast,
    encoding: 'utf8',
  });
}

it('isolates fallback checks from checkout, credentials and manual tests', () => {
  expect(fallback.permissions).toEqual({});
  expect(fallback.if).toContain('inputs.test_notification != true');
  expect(fallback.if).toContain(
    "needs.uptime.result == 'failure' || needs.integration.result == 'failure'",
  );
  expect(fallback.steps).toHaveLength(1);
  const result = simulate(false);
  expect(result.status, result.stderr).toBe(0);
  for (const { url } of checks) expect(result.stdout).toContain(url + ' — OK');
  expect(result.stdout).toContain('/activity.json — OK');
});

it('reports partial failures without leaking responses or dropping healthy probes', () => {
  const result = simulate(true);
  expect(result.status).toBe(1);
  expect(result.stdout).toContain('HTTP 204');
  expect(result.stdout).toContain('HTTP 301');
  expect(result.stdout).toContain('unexpected response');
  expect(result.stdout).toContain('request or parsing failed');
  expect(result.stdout).toContain('/mcp/healthz — OK');
  expect(result.stdout + result.stderr).not.toContain('private');
});

it('rejects missing commit IDs, generation times and page canonicals', () => {
  const result = simulate(false, true);
  expect(result.status).toBe(1);
  for (const url of [
    'https://the40thieves.dev/',
    'https://docs.the40thieves.dev/reliquary-tc',
    'https://the40thieves.dev/healthz',
    'https://the40thieves.dev/mcp/healthz',
  ])
    expect(result.stdout).toContain(url + ' — unexpected response');
});
