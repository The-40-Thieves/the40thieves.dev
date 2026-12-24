import { test, expect } from 'vitest';
import { verifyDownload } from '../src/lib/verify-download.ts';

const base = 'https://github.com/The-40-Thieves/codecalc/releases/';
const release = {
  name: null,
  tag: 'v0.13.0',
  url: base + 'tag/v0.13.0',
  body: null,
  published_at: '2026-09-21T00:00:00Z',
  prerelease: false,
};
const manifest = {
  kind: 'Checksums' as const,
  name: 'SHA256SUMS',
  size: 1441,
  url: base + 'download/v0.13.0/SHA256SUMS',
};
test('the verification command is bound to the exact release, workflow and published checksum file', () => {
  expect(verifyDownload({ release, releaseEvidence: [manifest] })?.command).toBe(
    'gh attestation verify SHA256SUMS --repo The-40-Thieves/codecalc --source-ref refs/tags/v0.13.0 --signer-workflow The-40-Thieves/codecalc/.github/workflows/release.yml',
  );
  expect(verifyDownload({ release, releaseEvidence: [] })).toBeUndefined();
  expect(
    verifyDownload({
      release,
      releaseEvidence: [{ ...manifest, url: base + 'download/v0.12.0/SHA256SUMS' }],
    }),
  ).toBeUndefined();
  for (const tag of ['latest', 'v1.0.0 extra', 'v1.0.0/other']) {
    expect(
      verifyDownload({
        release: { ...release, tag, url: base + 'tag/' + tag },
        releaseEvidence: [{ ...manifest, url: base + 'download/' + tag + '/SHA256SUMS' }],
      }),
    ).toBeUndefined();
  }
});
