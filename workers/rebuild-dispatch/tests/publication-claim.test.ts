import { DatabaseSync } from 'node:sqlite';
import { expect, test, vi } from 'vitest';
import { claimPublication, PublicationClaim } from '../src/publication-claim.ts';

const at = Date.UTC(2026, 11, 18, 12, 5);
test('one instance wins a tick, even after reopening the object or receiving a late delivery', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const sql = {
      exec(statement: string, ...params: number[]) {
        const result = db.prepare(statement).all(...params);
        return { toArray: () => result };
      },
    };
    const state = { storage: { sql } } as unknown as DurableObjectState;
    const namespace = () =>
      ({
        idFromName: (name: string) => name,
        get: (id: string) => {
          expect(id).toBe('publication');
          const object = new PublicationClaim(state);
          return {
            fetch: (url: string, init: RequestInit) =>
              Promise.resolve(object.fetch(new Request(url, init))),
          };
        },
      }) as unknown as DurableObjectNamespace;
    const results = await Promise.all([
      claimPublication(namespace(), at),
      claimPublication(namespace(), at + 100),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await claimPublication(namespace(), at + 900000)).toBe(true);
    expect(await claimPublication(namespace(), at)).toBe(false);
    await expect(claimPublication(namespace(), at + 60000)).rejects.toThrow('HTTP 400');
    expect(db.prepare('SELECT * FROM publication_tick').all()).toHaveLength(1);
  } finally {
    db.close();
  }
});

test('a broken claim service does not authorize an unguarded dispatch', async () => {
  const namespace = {
    idFromName: vi.fn(),
    get: () => ({ fetch: () => Promise.resolve(new Response(null, { status: 503 })) }),
  } as unknown as DurableObjectNamespace;
  await expect(claimPublication(namespace, at)).rejects.toThrow('HTTP 503');
});
