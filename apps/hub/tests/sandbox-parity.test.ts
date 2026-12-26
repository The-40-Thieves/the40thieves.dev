import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('isolated search uses the published engine and the same sample vault', () => {
  const source = (path: string) =>
    readFileSync(new URL(path, import.meta.url), 'utf8')
      .replaceAll('\r', '')
      .trim();
  expect(source('../../../workers/sandbox/public/reliquary-tc/notes.mjs')).toBe(
    source('../src/lib/dial-notes.ts').replaceAll(' as const;', ';'),
  );
  expect(source('../../../workers/sandbox/public/reliquary-tc/browser.mjs')).toBe(
    source('../src/vendor/reliquary/browser.mjs'),
  );
});
