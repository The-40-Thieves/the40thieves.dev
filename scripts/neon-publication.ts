import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';
import { snapshotSchema } from '../apps/hub/src/lib/mintlify.ts';
import { guideRevision, listedGuides } from '../packages/manifest/src/publication.ts';
import { toSlug } from '../packages/schemas/src/slug.ts';

const sha = /^[a-f0-9]{40}$/;
const repo = /^https:\/\/github\.com\/The-40-Thieves\/[\w.-]+$/;

export function deploymentRecord(
  headFile: unknown,
  index: unknown,
  siteSha: string,
  deployment: string,
  receipt?: unknown,
) {
  const snapshot = snapshotSchema.parse(index);
  if (
    !sha.test(siteSha) ||
    !/^\d+-\d+$/.test(deployment) ||
    !headFile ||
    typeof headFile !== 'object' ||
    !('revision' in headFile) ||
    typeof headFile.revision !== 'string' ||
    !/^[a-f0-9]{64}$/.test(headFile.revision) ||
    !index ||
    typeof index !== 'object' ||
    !('repositories' in index) ||
    headFile.revision !== index.repositories ||
    !('heads' in headFile) ||
    !Array.isArray(headFile.heads) ||
    !headFile.heads.length ||
    (!snapshot.stale && !snapshot.pages.length)
  )
    throw new Error('Inconsistent deployment artifacts');
  const heads: Record<string, string> = {};
  for (const pair of headFile.heads as unknown[]) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      typeof pair[0] !== 'string' ||
      !repo.test(pair[0]) ||
      pair[0] in heads ||
      typeof pair[1] !== 'string' ||
      !sha.test(pair[1])
    )
      throw new Error('Invalid repository head');
    heads[pair[0]] = pair[1];
  }
  if (!snapshot.stale) {
    const checked = snapshotSchema.parse(receipt);
    const slugs = new Set(
      Object.keys(heads).map((url) => toSlug(url.slice(url.lastIndexOf('/') + 1))),
    );
    if (
      checked.stale ||
      checked.verifiedAt !== snapshot.verifiedAt ||
      guideRevision(listedGuides(checked.pages, slugs)) !== snapshot.revision
    )
      throw new Error('Missing matching three-feed verification');
  }
  return { snapshot, heads, repositories: headFile.revision, siteSha, deployment };
}

function connect(url: string) {
  return neon(url, { fetchOptions: { signal: AbortSignal.timeout(15000), redirect: 'error' } });
}

export async function record(url: string, entry: ReturnType<typeof deploymentRecord>) {
  const sql = connect(url);
  const { snapshot, heads, repositories, siteSha, deployment } = entry;
  const { revision, verifiedAt, stale, pages } = snapshot;
  const writes = [];
  if (!stale) {
    writes.push(sql`INSERT INTO publication.guides (revision, pages)
      VALUES (${revision}, ${JSON.stringify(pages)}::jsonb) ON CONFLICT DO NOTHING`);
  }
  writes.push(sql`INSERT INTO publication.deployments
    (deployment, site_sha, repositories, heads, guide_revision, verified_at, verified_revision, retained_ids)
    VALUES (${deployment}, ${siteSha}, ${repositories}, ${JSON.stringify(heads)}::jsonb,
      ${revision}, ${verifiedAt}, ${stale ? null : revision},
      ${stale ? JSON.stringify(pages.map((p) => p.id)) : null}::jsonb)
    ON CONFLICT DO NOTHING`);
  await sql.transaction(writes);
}

export async function restore(url: string) {
  const sql = connect(url);
  const [row] =
    await sql`SELECT revision, pages, verified_at, retained_ids, deployed_revision FROM publication.recovery`;
  if (!row) return;
  const snapshot = snapshotSchema.parse({
    version: 1,
    stale: false,
    verifiedAt: (row.verified_at instanceof Date
      ? row.verified_at
      : new Date(String(row.verified_at))
    ).toISOString(),
    revision: row.revision as unknown,
    pages: row.pages as unknown,
  });
  if (row.retained_ids === null && row.deployed_revision === snapshot.revision) return snapshot;
  if (
    !Array.isArray(row.retained_ids) ||
    !row.retained_ids.every((id: unknown) => typeof id === 'string')
  )
    throw new Error('Invalid retained guide list');
  const allowed = new Set(row.retained_ids);
  const pages = snapshot.pages.filter((p) => allowed.has(p.id));
  const revision = guideRevision(pages);
  if (revision !== row.deployed_revision) throw new Error('Mismatched guide withdrawals');
  return { ...snapshot, stale: true, pages, revision };
}

async function artifact(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8')) as unknown;
}

async function main() {
  const url = process.env.NEON_DATABASE_URL;
  const dir = process.env.RUNNER_TEMP;
  if (!url || !dir) throw new Error('Missing production configuration');
  if (process.argv[2] === 'restore') {
    const snapshot = await restore(url);
    if (!snapshot) {
      console.log('No verified Neon deployment yet');
      return;
    }
    await writeFile(join(dir, 'neon-recovery.json'), JSON.stringify(snapshot), {
      flag: 'wx',
      mode: 0o600,
    });
    console.log('Staged Neon guide recovery', snapshot.revision, snapshot.pages.length);
  } else if (process.argv[2] === 'record') {
    const entry = deploymentRecord(
      await artifact(join(dir, 'repository-heads.json')),
      await artifact('apps/hub/dist/client/guide-index.json'),
      process.env.GITHUB_SHA ?? '',
      [process.env.GITHUB_RUN_ID, process.env.GITHUB_RUN_ATTEMPT].join('-'),
      await artifact(join(dir, 'verified-guides.json')).catch(() => undefined),
    );
    await record(url, entry);
    console.log(
      'Recorded deployment',
      entry.deployment,
      entry.repositories,
      entry.snapshot.revision,
      entry.snapshot.stale ? 'stale' : 'verified',
    );
  } else throw new Error('Expected restore or record');
}

if (import.meta.main) {
  main().catch(() => {
    // Never print a driver exception, connection string, or query parameters in CI.
    console.error(
      '::warning::Neon publication sync failed. Check the production roles and deployment artifacts.',
    );
    process.exitCode = 1;
  });
}
