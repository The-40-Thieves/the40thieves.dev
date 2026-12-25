import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the release showcase uses the reviewed Blender render', () => {
  const movie = readFileSync('apps/hub/public/brand/summit-instrument.mp4');
  expect(createHash('sha256').update(movie).digest('hex')).toBe(
    '2ff58eaa62fb02432ecd739aedb5eb0de8e1b155a71676a7be543c2fae3fca70',
  );
});
