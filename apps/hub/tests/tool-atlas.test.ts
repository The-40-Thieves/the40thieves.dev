import { publishedGuides } from '@the40thieves/manifest/publication';
import { expect, test, vi } from 'vitest';
import { configuration, ids, installLink, stackSchema, type Stack } from '../src/lib/stack.ts';
import { stackRequest } from '../src/lib/stack-api.ts';
import { toolAtlas } from '../src/lib/tool-atlas.ts';

const stack: Stack = { client: 'vscode', servers: ['the40thieves-dev', 'agent-graph'] };
const id = 'b80b20f8-2ff2-4448-bde9-ded892dea163';
const origin = 'https://the40thieves.dev';
const url = origin + '/stacks.json';

test('only the three reviewed clients and nonempty, unique server selections can be shared', () => {
  expect(stackSchema.parse({ ...stack, servers: ids })).toEqual({ ...stack, servers: ids });
  for (const servers of [[], ['agent-graph', 'agent-graph'], ['constructor'], ['unlisted']]) {
    expect(stackSchema.safeParse({ ...stack, servers }).success).toBe(false);
  }
  expect(stackSchema.safeParse({ ...stack, client: 'unknown' }).success).toBe(false);
  expect(stackSchema.safeParse({ ...stack, command: 'other' }).success).toBe(false);
});

test('configuration is deterministic, with client-specific HTTP and stdio entries', () => {
  expect(configuration(stack)).toBe(
    configuration({ ...stack, servers: [...stack.servers].reverse() }),
  );
  expect(JSON.parse(configuration(stack))).toEqual({
    servers: {
      'agent-graph': { type: 'stdio', command: 'agent-graph-mcp', args: [] },
      the40thieves: { type: 'http', url: origin + '/mcp' },
    },
  });
  for (const client of ['cursor', 'claude-code'] as const) {
    expect(JSON.parse(configuration({ ...stack, client }))).toEqual({
      mcpServers: {
        'agent-graph': { command: 'agent-graph-mcp', args: [] },
        the40thieves:
          client === 'cursor' ? { url: origin + '/mcp' } : { type: 'http', url: origin + '/mcp' },
      },
    });
  }
  expect(installLink('reliquary-tc', 'cursor')).toBeUndefined();
  expect(installLink('caravanserai', 'vscode')).toBeUndefined();
  expect(installLink('agent-graph', 'cursor')).toBeUndefined();
  expect(installLink('alexandria-mcp', 'cursor')).toMatch(/^cursor:/);
  expect(installLink('codecalc', 'vscode')).toBeUndefined();
  expect(installLink('the40thieves-dev', 'vscode')).toMatch(/^vscode:/);
});

test('Neon history cannot revive a deleted guide, an old summary or a hidden server', () => {
  const project = {
    listed: true,
    mcpb: null,
    slug: 'reliquary-tc',
    url: origin + '/reliquary-tc/',
  };
  const key = 'reliquary-tc/tools/reference/search';
  const guide = {
    id: key,
    title: 'Search',
    summary: 'Current',
    href: 'https://docs.the40thieves.dev/' + key,
    revision: 'a'.repeat(64),
  };
  expect(toolAtlas([{ ...project, listed: false }], [guide], [guide])).toEqual([]);
  expect(toolAtlas([project], [], [guide])[0].tools).toEqual([]);
  const rows = toolAtlas([project], [guide], [{ ...guide, summary: 'Old' }]);
  expect(rows[0].verified).toBe(0);
  expect(rows[0].tools).toEqual([{ name: 'search', summary: 'Current', href: guide.href }]);
  expect(toolAtlas([project], [guide], [guide])[0].verified).toBe(1);
  expect(toolAtlas([{ ...project, slug: 'agent-graph' }], [], [])[0].tools).toContainEqual({
    name: 'file_history',
  });
});

test('invalid writes and lookups never reach the store', async () => {
  const store = { save: vi.fn(() => Promise.resolve(id)), get: vi.fn(() => Promise.resolve(null)) };
  const post = (body: string, headers: Record<string, string> = {}) =>
    stackRequest(
      new Request(url, {
        method: 'POST',
        body,
        headers: {
          origin,
          'content-type': 'application/json',
          'content-length': String(body.length),
          ...headers,
        },
      }),
      store,
    );
  const json = JSON.stringify(stack);
  expect((await post(json, { origin: 'https://example.com' })).status).toBe(403);
  expect((await post(json, { 'content-type': 'text/plain' })).status).toBe(415);
  expect((await post(' '.repeat(513))).status).toBe(413);
  expect((await post('invalid')).status).toBe(400);
  expect((await post(JSON.stringify({ ...stack, path: '/private' }))).status).toBe(400);
  expect((await stackRequest(new Request(url + '?id=invalid'), store)).status).toBe(400);
  expect(store.save).not.toHaveBeenCalled();
  expect(store.get).not.toHaveBeenCalled();
  expect(await (await post(json)).json()).toEqual({ id });
  expect(store.save).toHaveBeenCalledWith(stack);
  const request = new Request(url + '?id=' + id);
  expect((await stackRequest(request, store)).status).toBe(404);
  const result = await stackRequest(request, { ...store, get: () => Promise.resolve(stack) });
  expect(result.headers.get('cache-control')).toBe('no-store');
  expect(await result.json()).toEqual(stack);
});

test('the verified catalog supplies tools without dedicated references', () => {
  const id = 'reliquary-tc/tools/tool-catalog';
  const href = 'https://docs.the40thieves.dev/' + id;
  const guides = publishedGuides(
    '- [Catalog](' + href + '.md)',
    '# Tool Catalog\nSource: ' +
      href +
      '\n\n| [`lookup`](example) | read |\n| `other.item` | write |',
    undefined,
  );
  expect(guides[0].catalogNames).toEqual(['lookup', 'other.item']);
  const rows = toolAtlas(
    [{ listed: true, mcpb: null, slug: 'reliquary-tc', url: origin }],
    guides,
    [],
  );
  expect(rows[0].tools).toEqual([
    { name: 'lookup', href },
    { name: 'other.item', href },
  ]);
});
