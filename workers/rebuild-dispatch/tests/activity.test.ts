import { expect, test, vi } from 'vitest';
import { ActivityAuthError, ACTIVITY_KEY, refreshActivity } from '../src/activity.ts';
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
const pageInfo = { hasNextPage: false, endCursor: null };
const nodes = [make(repo), make(repo + '-unknown'), make(repo + '-excluded', 'hub-exclude')];
const catalog = {
  projects: [repo, repo + '-excluded'].map((r) => ({ repo: r, listed: true, page: '/a/' })),
};
const store = { get: vi.fn(), put: vi.fn(), delete: vi.fn() };
test('a public empty repository has no activity but is not a withdrawal', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ projects: catalog.projects.slice(0, 1) }))
    .mockResolvedValueOnce(
      Response.json({
        data: {
          organization: {
            repositories: {
              totalCount: 1,
              pageInfo,
              nodes: [{ ...make(repo), defaultBranchRef: null }],
            },
          },
        },
      }),
    );
  const result = await refreshActivity({ ...store, put: vi.fn() }, 'test', request);
  expect(result.removed).toBe(false);
});
test('publish only listed public activity and never replace the last snapshot on API errors', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(
      Response.json({
        data: { organization: { repositories: { totalCount: 3, pageInfo, nodes } } },
      }),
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
              pageInfo,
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

test('follow the public catalog cursor and surface expired credentials separately', async () => {
  const page = (url: string, hasNextPage: boolean) =>
    Response.json({
      data: {
        organization: {
          repositories: {
            totalCount: 2,
            nodes: [make(url)],
            pageInfo: { hasNextPage, endCursor: 'next' },
          },
        },
      },
    });
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(page(repo + '-unknown', true))
    .mockResolvedValueOnce(page(repo, false));
  const put = vi.fn();
  await refreshActivity({ ...store, put }, 'test', request);
  expect(request.mock.calls[2]?.[1]).toMatchObject({
    body: expect.stringContaining('"after":"next"') as unknown,
  });
  expect(put.mock.calls[0]?.[1]).toContain(repo);
  request
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  await expect(refreshActivity({ ...store, put }, 'test', request)).rejects.toBeInstanceOf(
    ActivityAuthError,
  );
  expect(put).toHaveBeenCalledTimes(1);
});

test('a rejected token is reported by status so the caller can drop it', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(catalog))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  await expect(refreshActivity(store, 'test', request)).rejects.toThrow('HTTP 401');
});

test('a redirect on either fetch never forwards credentials or replaces the last snapshot', async () => {
  const put = vi.fn();
  for (const source of ['catalog', 'github']) {
    const redirect = Response.redirect('https://example.org/', 307);
    const request = vi
      .fn()
      .mockResolvedValueOnce(source === 'catalog' ? redirect : Response.json(catalog))
      .mockResolvedValueOnce(
        source === 'github'
          ? redirect
          : Response.json({
              data: { organization: { repositories: { totalCount: 3, pageInfo, nodes } } },
            }),
      );
    await expect(refreshActivity({ ...store, put }, 'test', request)).rejects.toThrow(
      source === 'github' ? 'HTTP 307' : 'Catalog unavailable',
    );
    expect(request).toHaveBeenCalledTimes(2);
    for (const [, init] of request.mock.calls) expect(init).toMatchObject({ redirect: 'manual' });
    expect(request.mock.calls[0]?.[1]).not.toHaveProperty('headers');
  }
  expect(put).not.toHaveBeenCalled();
});
