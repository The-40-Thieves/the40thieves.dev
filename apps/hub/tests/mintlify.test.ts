import { expect, test, vi } from 'vitest';
import { docsHome, parseGuides, projectGuides } from '../src/lib/mintlify.ts';
import { loadSnapshot, mintlifyLoader, readIndex } from '../src/loaders/mintlify.ts';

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
  const request = vi.fn((url: string) => {
    const content = url.includes('sitemap.xml')
      ? '<urlset><url><loc>' + docsHome + 'caravanserai</loc></url></urlset>'
      : url.includes('llms-full.txt')
        ? '# Preview\nSource: ' + docsHome + 'caravanserai/index\n\nBody'
        : '- [Preview](' + docsHome + 'caravanserai/index.md)';
    return Promise.resolve(new Response(content));
  });
  vi.stubGlobal('fetch', request);
  try {
    expect((await mintlifyLoader())[0].pages[0].href).toBe(docsHome + 'caravanserai');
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
    const url = docsHome + 'llms.txt?build=123-2';
    if (recovers) await expect(readIndex(url)).resolves.toContain('reliquary-tc');
    else await expect(readIndex(url)).rejects.toThrow('Index timed out');
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0][0]).toBe(url);
    expect(request.mock.calls[1][0]).toBe(url);
    expect(request.mock.calls[1][1].signal).toBe(second);
    expect(warn).not.toHaveBeenCalled();
  } finally {
    deadline.mockRestore();
    warn.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test('an outage without a verified snapshot cannot publish an empty index', async () => {
  vi.stubEnv('HUB_DOCS_FIXTURE', undefined);
  vi.stubEnv('HUB_GITHUB_FIXTURE', undefined);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  try {
    await expect(loadSnapshot()).rejects.toThrow('HTTP 503');
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenCalledOnce();
  } finally {
    warn.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
