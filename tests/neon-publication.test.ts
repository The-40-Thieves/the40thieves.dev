import { beforeEach, expect, test, vi } from 'vitest';
import { deploymentRecord, record, restore } from '../scripts/neon-publication.ts';
import { catalogRevision, docsHome, guideRevision } from '../packages/manifest/src/publication.ts';

const sql = vi.hoisted(() => Object.assign(vi.fn(), { transaction: vi.fn() }));
vi.mock('@neondatabase/serverless', () => ({ neon: () => sql }));
beforeEach(() => {
  vi.resetAllMocks();
});

const repo = 'https://github.com/The-40-Thieves/agent-graph';
const sha = 'a'.repeat(40);
const input = { revision: 'b'.repeat(64), heads: [[repo, sha]] };
const pages = ['agent-graph', 'agent-graph/cli'].map((id) => ({
  id,
  href: docsHome + id,
  title: id,
  summary: 'Overview',
  revision: 'c'.repeat(64),
}));
const verifiedAt = '2026-12-23T01:02:03.000Z';
const revision = guideRevision(pages);
const index = {
  version: 1,
  verifiedAt,
  stale: false,
  pages,
  revision,
  repositories: input.revision,
};

test('rejects mixed builds, foreign or duplicate repository heads and invalid guide revisions', () => {
  for (const heads of [
    [],
    [[repo, 'bad']],
    [['https://example.org/project', sha]],
    [...input.heads, ...input.heads],
  ]) {
    expect(() => deploymentRecord({ ...input, heads }, index, sha, '1-1', index)).toThrow();
  }
  for (const bad of [
    { repositories: 'd'.repeat(64) },
    { revision: '0'.repeat(64) },
    { pages: [], revision: guideRevision([]) },
  ]) {
    expect(() => deploymentRecord(input, { ...index, ...bad }, sha, '1-1', index)).toThrow();
  }
});

test('fresh builds require a valid matching live feed receipt', () => {
  for (const receipt of [
    undefined,
    { ...index, stale: true },
    { ...index, verifiedAt: '2026-12-24T00:00:00.000Z' },
    { ...index, pages: [], revision: guideRevision([]) },
  ]) {
    expect(() => deploymentRecord(input, index, sha, '1-1', receipt)).toThrow();
  }
});

test('a verified deployment commits guide metadata and heads in one transaction', async () => {
  sql.mockReturnValueOnce('guides').mockReturnValueOnce('deployment');
  const entry = deploymentRecord(input, { ...index, evidence: ['not stored'] }, sha, '42-1', index);
  await record('test', entry);
  expect(sql.transaction).toHaveBeenCalledWith(['guides', 'deployment']);
  expect(sql.mock.calls[0]?.[1]).toBe(revision);
  expect(JSON.parse(String(sql.mock.calls[0]?.[2]))).toEqual(pages);
  expect(sql.mock.calls[1]?.slice(1)).toEqual([
    '42-1',
    sha,
    input.revision,
    JSON.stringify({ [repo]: sha }),
    revision,
    verifiedAt,
    revision,
    null,
  ]);
});

test('a stale build records only an observation and retained IDs', async () => {
  await record('test', deploymentRecord(input, { ...index, stale: true }, sha, '42-2'));
  expect(sql).toHaveBeenCalledOnce();
  expect(sql.mock.calls[0]?.slice(-2)).toEqual([null, JSON.stringify(pages.map((p) => p.id))]);
});

test('recovery verifies the original hash before honoring subsequent withdrawals', async () => {
  const row = {
    verified_at: verifiedAt,
    revision,
    pages,
    retained_ids: ['agent-graph'],
    deployed_revision: guideRevision(pages.slice(0, 1)),
  };
  sql
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ ...row, revision: '0'.repeat(64) }])
    .mockResolvedValueOnce([{ ...row, deployed_revision: revision }])
    .mockResolvedValueOnce([row]);
  expect(await restore('test')).toBeUndefined();
  await expect(restore('test')).rejects.toThrow('Inconsistent documentation snapshot');
  await expect(restore('test')).rejects.toThrow('Mismatched guide withdrawals');
  expect(await restore('test')).toEqual({
    version: 1,
    verifiedAt,
    stale: true,
    pages: pages.slice(0, 1),
    revision: guideRevision(pages.slice(0, 1)),
  });
});

test('the Neon receipt, stored pages and restored Atlas agree on catalog-only names', async () => {
  const id = 'reliquary-tc/tools/tool-catalog';
  const catalog = {
    title: 'Tool catalog',
    summary: 'Tools',
    catalogBodyRevision: 'd'.repeat(64),
    revision: catalogRevision('d'.repeat(64), ['catalog_only']),
    id,
    href: docsHome + id,
    catalogNames: ['catalog_only'],
  };
  const guides = [...pages, catalog];
  const verified = { ...index, pages: guides, revision: guideRevision(guides) };
  const heads = {
    ...input,
    heads: [...input.heads, ['https://github.com/The-40-Thieves/reliquary-tc', sha]],
  };
  const other = [
    ...pages,
    {
      ...catalog,
      catalogNames: ['different'],
      revision: catalogRevision(catalog.catalogBodyRevision, ['different']),
    },
  ];
  expect(() =>
    deploymentRecord(heads, verified, sha, '43-1', {
      ...verified,
      pages: other,
      revision: guideRevision(other),
    }),
  ).toThrow('Missing matching three-feed verification');
  await record('test', deploymentRecord(heads, verified, sha, '43-1', verified));
  const stored: unknown = JSON.parse(String(sql.mock.calls[0]?.[2]));
  expect(stored).toEqual(guides);
  sql.mockResolvedValueOnce([
    {
      verified_at: verifiedAt,
      revision: verified.revision,
      pages: stored,
      retained_ids: null,
      deployed_revision: verified.revision,
    },
  ]);
  expect((await restore('test'))?.pages).toEqual(guides);
});
