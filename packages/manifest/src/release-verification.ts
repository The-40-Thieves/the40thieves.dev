/** The CodeCalc workflow signs the checksum list and CycloneDX document. */
export const codecalcRepo = 'The-40-Thieves/codecalc';
export const checksumFile = 'SHA256SUMS';
export const inventoryFile = 'codecalc-sbom.cyclonedx.json';
export const versionTag = /^v\d+\.\d+\.\d+$/;

export function provenanceArgs(tag: string) {
  if (!versionTag.test(tag)) throw new Error('Unexpected release tag');
  return [
    '--repo',
    codecalcRepo,
    '--source-ref',
    'refs/tags/' + tag,
    '--signer-workflow',
    codecalcRepo + '/.github/workflows/release.yml',
  ];
}
