// Local-only THE-2075 rehearsal. No route, deployment binding or upstream account.
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { expect, test } from 'vitest';
import { z } from 'zod';
import { memoryQuotaStore, QUOTA_SOURCES } from '../../relay/src/quota.ts';
import { BASE, harness, sessionRequest, SITE } from '../../relay/tests/fakes.ts';
import { fakeContext } from './fake-kv.ts';

test('lite library_ask uses a verified session, the browser quota route, pause and recovery', async () => {
  let paused = false;
  const relay = harness({
    paused: () => Promise.resolve(paused),
    quota: {
      sources: QUOTA_SOURCES,
      keys: new Map([['courtlistener', 'fixture-operator']]),
      store: memoryQuotaStore(),
      metric: () => undefined,
    },
    answer: () => Promise.resolve(Response.json({ results: [{ caseName: 'Fixture opinion' }] })),
  });
  const mint = (token: string) => relay.send(sessionRequest(JSON.stringify({ token })));
  expect((await mint('invalid')).ok).toBe(false);
  const proof = await mint('good-token');
  expect(proof.ok).toBe(true);
  const { session } = await proof.json<{ session: string }>();
  expect(QUOTA_SOURCES.has('courtlistener')).toBe(true);
  let credential = '';
  const handler = createMcpHandler(
    () => {
      const server = new McpServer({ name: 'alexandria-lite-test', version: '0.0.0' });
      server.registerTool(
        'library_ask',
        {
          description: 'Public CourtListener case metadata only',
          inputSchema: z.strictObject({ query: z.string().trim().min(1).max(256) }),
          annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
        },
        async ({ query }) => {
          const target = new URL('https://www.courtlistener.com/api/rest/v4/search/');
          target.searchParams.set('q', query);
          const response = await relay.send(
            new Request(BASE + '/v1/quota/courtlistener', {
              headers: {
                origin: SITE,
                'cf-connecting-ip': '203.0.113.7',
                'x-relay-target': target.href,
                'x-relay-session': credential,
              },
            }),
          );
          return {
            isError: !response.ok,
            content: [{ type: 'text', text: await response.text() }],
          };
        },
      );
      return Promise.resolve(server);
    },
    {
      route: '/mcp',
      legacy: 'stateless',
      responseMode: 'json',
      corsOptions: false,
      allowedHostnames: ['localhost'],
    },
  );
  const client = new Client({ name: 'lite-check', version: '0.0.0' });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL('https://localhost/mcp'), {
        fetch: async (url, init) => {
          const req = new Request(url, init);
          req.headers.set('host', 'localhost');
          return handler(req, {}, fakeContext());
        },
      }),
    );
    expect((await client.listTools()).tools.map((t) => t.name)).toEqual(['library_ask']);
    const ask = () => client.callTool({ name: 'library_ask', arguments: { query: 'habeas' } });
    expect((await ask()).isError).toBe(true);
    expect(relay.calls).toHaveLength(0);
    credential = session;
    const first = JSON.stringify(await ask());
    expect(first).toContain('Fixture opinion');
    expect(first).not.toContain('fixture-operator');
    expect(first).not.toContain(session);
    expect(relay.calls).toHaveLength(1);
    paused = true;
    expect(JSON.stringify(await ask())).toContain('paused');
    expect(relay.calls).toHaveLength(1);
    paused = false;
    expect(JSON.stringify(await ask())).toContain('Fixture opinion');
    for (let i = 2; i < 10; i++) expect((await ask()).isError).toBeFalsy();
    expect((await ask()).isError).toBe(true);
    expect(relay.calls).toHaveLength(10);
    await relay.settle();
  } finally {
    await client.close();
  }
});
