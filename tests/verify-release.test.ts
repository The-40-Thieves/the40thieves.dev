import { expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { checksums, verifyBytes } from '../scripts/verify-release.ts';

const bill = 'codecalc-sbom.cyclonedx.json';
const data = Buffer.from(
  JSON.stringify({ bomFormat: 'CycloneDX', components: [{ name: 'test' }] }),
);
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const sum = digest(data);
const assets = [bill, 'tool.zip', 'SHA256SUMS'];
const manifest = sum + '  ' + bill + '\n' + sum + ' *tool.zip\n';

test('the signed inventory binds each unique filename to its digest', () => {
  const hashes = checksums(manifest, assets);
  expect(hashes.get('tool.zip')).toBe(sum);
  expect(() => {
    verifyBytes(data, sum, bill);
  }).not.toThrow();
  expect(() => {
    verifyBytes(Buffer.from('changed'), sum, 'tool.zip');
  }).toThrow('Checksum mismatch');
  const empty = Buffer.from('{"bomFormat":"CycloneDX","components":[]}');
  expect(() => {
    verifyBytes(empty, digest(empty), bill);
  }).toThrow('CycloneDX');
});

test('reject omissions, extra assets, malformed lines, paths and repeated names', () => {
  for (const text of [
    manifest + manifest,
    manifest.replace('tool.zip', '../tool.zip'),
    manifest.slice(1),
    manifest.split('\n')[1] ?? '',
    manifest + sum + '  extra.zip',
  ]) {
    expect(() => checksums(text, assets)).toThrow();
  }
  expect(() => checksums(manifest, [...assets, 'extra.zip'])).toThrow();
});
