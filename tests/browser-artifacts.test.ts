import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// The Node-only test configuration intentionally excludes lib.dom.
declare const WebAssembly: {
  Module: {
    new (bytes: Uint8Array): WebAssembly.Module;
    imports(module: WebAssembly.Module): unknown[];
    exports(module: WebAssembly.Module): { name: string }[];
  };
};
const root = 'workers/sandbox/public/local/';
const audio = root + 'audio-forge/';
const vault = root + 'reliquary-tc/';
const binary = audio + 'forge-0.1.0.wasm';
test('reviewed local builds and film match the outputs checked for publication', () => {
  for (const [path, digest] of [
    [binary, '643c25008f5c61ea83e27b47ee1729972e4bc6b45df0adf4c3a1795a0509b6b7'],
    [vault + 'search.mjs', '2cbe3007aab7a62c032ee91d032d7c922a0d13cca2a6bea2b582863b7a68b75b'],
    [
      'apps/hub/public/brand/summit-instrument.mp4',
      '2ff58eaa62fb02432ecd739aedb5eb0de8e1b155a71676a7be543c2fae3fca70',
    ],
  ] as const)
    expect(createHash('sha256').update(readFileSync(path)).digest('hex'), path).toBe(digest);
  const module = new WebAssembly.Module(new Uint8Array(readFileSync(binary)));
  expect(WebAssembly.Module.imports(module)).toEqual([]);
  expect(WebAssembly.Module.exports(module).map((e) => e.name)).toEqual(
    expect.arrayContaining(['memory', 'prepare', 'master', 'reset']),
  );
  for (const dir of [audio, vault]) {
    expect(readFileSync(dir + 'LICENSE.txt', 'utf8')).toContain('Apache License');
    expect(readFileSync(dir + 'NOTICE.txt', 'utf8')).toContain('The 40 Thieves');
  }
  expect(readFileSync(audio + 'THIRD-PARTY.txt', 'utf8')).toContain(
    'https://crates.io/crates/symphonia/',
  );
});
