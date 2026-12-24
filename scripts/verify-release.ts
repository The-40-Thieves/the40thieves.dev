import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  codecalcRepo as repo,
  checksumFile as sums,
  inventoryFile as bill,
  provenanceArgs,
} from '../packages/manifest/src/release-verification.ts';
const filename = /^[A-Za-z0-9][A-Za-z0-9_.+-]*$/;

export function checksums(input: string, assets: readonly string[]) {
  const hashes = new Map<string, string>();
  for (const line of input.trimEnd().split(/\r?\n/)) {
    const parts = /^([a-f0-9]{64}) [ *](.+)$/.exec(line);
    assert(
      parts?.[1] && parts[2] && filename.test(parts[2]) && parts[2] !== sums,
      'Invalid checksum entry',
    );
    assert(!hashes.has(parts[2]), 'Duplicate checksum entry');
    hashes.set(parts[2], parts[1]);
  }
  assert(hashes.has(bill) && hashes.size > 1, 'Missing SBOM or package');
  assert.deepEqual(
    [...hashes.keys(), sums].sort(),
    [...assets].sort(),
    'Release asset list differs from signed manifest',
  );
  return hashes;
}

export function verifyBytes(bytes: Buffer, expected: string, name: string) {
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    expected,
    'Checksum mismatch for ' + name,
  );
  if (name === bill) {
    const sbom: unknown = JSON.parse(bytes.toString('utf8'));
    assert(
      sbom &&
        typeof sbom === 'object' &&
        'bomFormat' in sbom &&
        sbom.bomFormat === 'CycloneDX' &&
        'components' in sbom &&
        Array.isArray(sbom.components) &&
        sbom.components.length > 0,
      'Missing CycloneDX inventory',
    );
  }
}

function verifyLatest() {
  const run = (...args: string[]) =>
    execFileSync('gh', args, {
      encoding: 'utf8',
      timeout: 120000,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
  const tag = run(
    'release',
    'view',
    '--repo',
    repo,
    '--json',
    'tagName',
    '--jq',
    '.tagName',
  ).trim();
  const flags = provenanceArgs(tag);
  const names = run(
    'release',
    'view',
    tag,
    '--repo',
    repo,
    '--json',
    'assets',
    '--jq',
    '.assets[].name',
  )
    .trim()
    .split(/\r?\n/);
  assert(
    names.every((n) => filename.test(n)) && names.includes(sums),
    'Unexpected release filenames',
  );
  const dir = mkdtempSync(join(tmpdir(), 'codecalc-check-'));
  try {
    function attest(file: string) {
      run('attestation', 'verify', join(dir, file), ...flags);
    }
    function download(file: string) {
      run('release', 'download', tag, '--repo', repo, '--pattern', file, '--dir', dir);
    }
    download(sums);
    attest(sums);
    const hashes = checksums(readFileSync(join(dir, sums), 'utf8'), names);
    for (const [name, digest] of hashes) {
      download(name);
      verifyBytes(readFileSync(join(dir, name)), digest, name);
    }
    attest(bill);
    console.log(
      repo,
      tag,
      hashes.size,
      'file digests matched the signed checksum list. SBOM provenance and inventory checked.',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (import.meta.main) verifyLatest();
