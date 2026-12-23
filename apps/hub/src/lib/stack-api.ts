import { neon } from '@neondatabase/serverless';
import { stackSchema, linkId, type Stack } from './stack.ts';

export function stackStore(url: string) {
  const sql = neon(url, {
    fetchOptions: { signal: AbortSignal.timeout(8000), redirect: 'manual' },
  });
  return {
    async save(stack: Stack) {
      const [row] = await sql`SELECT atlas.share(${stack.client}, ${stack.servers}::text[]) AS id`;
      return linkId.parse(row.id);
    },
    async get(id: string) {
      const rows = await sql`SELECT client, servers FROM atlas.open_stack(${id}::uuid)`;
      return rows.length ? stackSchema.parse(rows[0]) : null;
    },
  };
}

function response(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

export async function stackRequest(request: Request, store: ReturnType<typeof stackStore>) {
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const id = linkId.safeParse(url.searchParams.get('id'));
    if (!id.success) return response(null, 400);
    const stack = await store.get(id.data);
    return response(stack, stack ? 200 : 404);
  }
  if (request.method !== 'POST') return response(null, 405);
  if (request.headers.get('origin') !== url.origin) return response(null, 403);
  if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
    return response(null, 415);
  const length = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(length) || length < 1 || length > 512) return response(null, 413);
  const result = stackSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return response(null, 400);
  return response({ id: await store.save(result.data) });
}
