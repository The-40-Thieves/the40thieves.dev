import { test, expect } from 'vitest';
import { call, connectV2, testEnv } from './client.ts';
import { loadedKv, fixture } from './fake-kv.ts';
import { resetDataCache } from '../src/data.ts';
import type { Manifest } from '@the40thieves/schemas';

const manifest = JSON.parse(fixture('manifest.json')) as Manifest;
const href = 'https://docs.the40thieves.dev/codecalc/contract';
const page = {
  id: 'codecalc/contract',
  href,
  title: 'Contract',
  revision: 'a'.repeat(64),
  passages: [{ heading: 'Limits', text: 'Check the unenforced limits before executing a script.' }],
};
test.each([true, false])(
  'guide search and read respect publication generation, current=%s',
  async (current) => {
    resetDataCache();
    const kv = loadedKv().set(
      'guide-passages.json',
      JSON.stringify({
        generated_at: current ? manifest.generated_at : 'old',
        pages: [page, { ...page, id: 'private', href: 'https://docs.the40thieves.dev/private' }],
      }),
    );
    const client = await connectV2({ ...testEnv(), MCP_KV: kv as unknown as KVNamespace });
    try {
      const reply = await call(client, 'search_docs', { query: 'codecalc unenforced limits' });
      const result = await call(client, 'read_doc', { path: href });
      if (current) {
        expect(reply.structuredContent).toMatchObject({ untrusted: true });
        expect(reply.structuredContent?.['results']).toContainEqual(
          expect.objectContaining({ path: href, heading: 'Limits', revision: page.revision }),
        );
        expect(result.structuredContent).toMatchObject({
          path: href,
          untrusted: true,
          revision: page.revision,
        });
        expect(result.structuredContent?.['text']).toContain('unenforced limits');
      } else {
        expect(result.isError).toBe(true);
        expect(JSON.stringify(reply)).not.toContain(href);
      }
      for (const path of [
        'https://docs.the40thieves.dev/private',
        href + '?x=1',
        'https://example.com',
      ])
        expect((await call(client, 'read_doc', { path })).isError).toBe(true);
    } finally {
      await client.close();
      resetDataCache();
    }
  },
);
