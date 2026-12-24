import { codecalcRepo, checksumFile, provenanceArgs, versionTag } from '@the40thieves/manifest';
import type { ProjectEntry } from '@the40thieves/schemas';

export function verifyDownload({
  release,
  releaseEvidence,
}: Pick<ProjectEntry, 'release' | 'releaseEvidence'>) {
  if (!release || !versionTag.test(release.tag)) return;
  const base = 'https://github.com/' + codecalcRepo + '/releases/';
  if (
    release.url !== base + 'tag/' + release.tag ||
    !releaseEvidence?.some(
      (f) =>
        f.name === checksumFile &&
        f.kind === 'Checksums' &&
        f.url === base + 'download/' + release.tag + '/' + checksumFile,
    )
  )
    return;
  return {
    title: 'Verify a download',
    instructions:
      'Sign in to GitHub CLI with gh auth login if needed. Download SHA256SUMS and your package into the same folder. Run this command there to verify the signed list, then compare your file’s SHA-256 digest with its entry.',
    command: ['gh', 'attestation', 'verify', checksumFile, ...provenanceArgs(release.tag)].join(
      ' ',
    ),
  };
}
