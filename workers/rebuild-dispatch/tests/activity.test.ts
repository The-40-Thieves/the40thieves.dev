import { expect, test, vi } from 'vitest';
import { ACTIVITY_KEY, refreshActivity } from '../src/activity.ts';
const repo = 'https://github.com/The-40-Thieves/agent-graph';
const make = (url: string, topic = '') => ({
  url,
  repositoryTopics: { nodes: [{ topic: { name: topic } }] },
  defaultBranchRef: {
    target: {
      oid: 'a'.repeat(40),
      statusCheckRollup: { state: 'SUCCESS' },
      message: 'never publish',
    },
  },
  issues: { totalCount: 1 },
  pullRequests: { totalCount: 2 },
  milestones: { totalCount: 3 },
});
const nodes = [make(repo), make(repo + '-unknown'), make(repo + '-excluded', 'hub-exclude')];
const catalog = {
  projects: [repo, repo + '-excluded'].map((r) => ({ repo: r, listed: true, page: '/a/' })),
};
const store = { get: vi.fn(), put: vi.fn(), delete: vi.fn() };
test('publish only listed public activity and never replace the last snapshot on API errors', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(
      Response.json({ data: { organization: { repositories: { totalCount: 3, nodes } } } }),
    );
  await refreshActivity(store, 'test', request);
  expect(request.mock.calls[0]?.[1]).not.toHaveProperty('headers');
  expect(store.put).toHaveBeenCalledWith(ACTIVITY_KEY, expect.any(String), { expirationTtl: 900 });
  expect(JSON.parse(String(store.put.mock.calls[0]?.[1]))).toEqual({
    at: expect.any(String) as unknown,
    rows: [{ repo, sha: 'a'.repeat(40), checks: 'SUCCESS', issues: 1, pulls: 2, milestones: 3 }],
  });
  request
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(Response.json({ errors: [{}] }));
  await expect(refreshActivity(store, 'test', request)).rejects.toThrow('Incomplete');
  expect(store.put).toHaveBeenCalledTimes(1);
});

test('retry without check rollups only when GitHub denies that optional field', async () => {
  const current = make(repo);
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(
      Response.json({
        errors: [{ type: 'FORBIDDEN', path: ['defaultBranchRef', 'target', 'statusCheckRollup'] }],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        data: {
          organization: {
            repositories: {
              totalCount: 1,
              nodes: [{ ...current, defaultBranchRef: { target: { oid: 'b'.repeat(40) } } }],
            },
          },
        },
      }),
    );
  const put = vi.fn();
  await refreshActivity({ ...store, put }, 'test', request);
  expect(request.mock.calls[2]?.[1]).toMatchObject({
    body: expect.stringContaining('"checks":false') as unknown,
  });
  expect(put.mock.calls[0]?.[1]).toContain('"checks":null');
});

test('a rejected token is reported by status so the caller can drop it', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  await expect(refreshActivity(store, 'test', request)).rejects.toThrow('HTTP 401');
});
