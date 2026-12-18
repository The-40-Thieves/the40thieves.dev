import { expect, test, vi } from 'vitest';
import { docsHome, parseGuides, projectGuides } from '../src/lib/mintlify.ts';
import { mintlifyLoader } from '../src/loaders/mintlify.ts';

test('only canonical Mintlify pages from the docs host become destinations', () => {
  const pages = parseGuides(
    [
      '- [Root](' + docsHome + 'index.md)',
      '- [Overview](' + docsHome + 'agent-graph/index.md): Getting started',
      '- [Duplicate](' + docsHome + 'agent-graph.md)',
      '- [File history](' + docsHome + 'agent-graph/file-history.md)',
      '- [Spoof](https://docs.the40thieves.dev.example.org/agent-graph.md)',
      '- [Traversal](' + docsHome + '../private.md)',
      '- [Query](' + docsHome + 'example.md?x=1)',
      '- [Bad](javascript:alert)',
    ].join('\r\n'),
  );
  expect(pages).toHaveLength(2);
  const project = projectGuides('agent-graph', pages);
  expect(project.overview).toMatchObject({
    href: docsHome + 'agent-graph',
    summary: 'Getting started',
  });
  expect(project.links.map((g) => g.href)).toEqual([docsHome + 'agent-graph/file-history']);
  expect(projectGuides('codecalc', pages).links).toEqual([]);
});

test('Caravanserai retains its policy reference when the docs feed is unavailable', () => {
  expect(projectGuides('caravanserai', []).links.map((guide) => guide.href)).toEqual([
    'https://github.com/The-40-Thieves/caravanserai/blob/main/docs/standalone.mdx',
  ]);
});

test('CI rebuilds refresh the index while public guide links stay canonical', async () => {
  vi.stubEnv('HUB_DOCS_FIXTURE', undefined);
  vi.stubEnv('HUB_GITHUB_FIXTURE', undefined);
  vi.stubEnv('GITHUB_RUN_ID', '123');
  vi.stubEnv('GITHUB_RUN_ATTEMPT', '1');
  const request = vi.fn(() =>
    Promise.resolve(new Response('- [Preview](' + docsHome + 'caravanserai/index.md)')),
  );
  vi.stubGlobal('fetch', request);
  try {
    expect((await mintlifyLoader())[0].href).toBe(docsHome + 'caravanserai');
    expect(request).toHaveBeenCalledWith(docsHome + 'llms.txt?build=123-1', expect.anything());
    vi.stubEnv('GITHUB_RUN_ATTEMPT', '2');
    await mintlifyLoader();
    expect(request).toHaveBeenCalledWith(docsHome + 'llms.txt?build=123-2', expect.anything());
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test.each([
  { stage: 'fetch', recovers: true },
  { stage: 'fetch', recovers: false },
  { stage: 'body', recovers: true },
])('a timeout during $stage gets one retry (recovered: $recovers)', async ({ stage, recovers }) => {
  vi.stubEnv('HUB_DOCS_FIXTURE', undefined);
  vi.stubEnv('HUB_GITHUB_FIXTURE', undefined);
  vi.stubEnv('GITHUB_RUN_ID', '123');
  vi.stubEnv('GITHUB_RUN_ATTEMPT', '2');
  const timeout = new DOMException('Index timed out', 'TimeoutError');
  const firstRequest = new AbortController();
  const first = firstRequest.signal;
  if (stage === 'fetch') firstRequest.abort(timeout);
  const second = recovers ? new AbortController().signal : AbortSignal.abort(timeout);
  const deadline = vi
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValueOnce(first)
    .mockReturnValueOnce(second);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const request = vi.fn((_url: string, { signal }: { signal: AbortSignal }) => {
    if (signal.aborted) return Promise.reject(timeout);
    if (signal === first) {
      const response = new Response();
      vi.spyOn(response, 'text').mockImplementation(() => {
        firstRequest.abort(timeout);
        return Promise.reject(timeout);
      });
      return Promise.resolve(response);
    }
    return Promise.resolve(new Response('- [Overview](' + docsHome + 'reliquary-tc/index.md)'));
  });
  vi.stubGlobal('fetch', request);
  try {
    const pages = await mintlifyLoader();
    expect(pages.map((page) => page.href)).toEqual(recovers ? [docsHome + 'reliquary-tc'] : []);
    expect(request).toHaveBeenCalledTimes(2);
    const url = docsHome + 'llms.txt?build=123-2';
    expect(request.mock.calls[0][0]).toBe(url);
    expect(request.mock.calls[1][0]).toBe(url);
    expect(request.mock.calls[1][1].signal).toBe(second);
    expect(warn).toHaveBeenCalledTimes(recovers ? 0 : 1);
  } finally {
    deadline.mockRestore();
    warn.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test('a docs outage does not fail a hub build', async () => {
  vi.stubEnv('HUB_DOCS_FIXTURE', undefined);
  vi.stubEnv('HUB_GITHUB_FIXTURE', undefined);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  try {
    expect(await mintlifyLoader()).toEqual([]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
  } finally {
    warn.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
