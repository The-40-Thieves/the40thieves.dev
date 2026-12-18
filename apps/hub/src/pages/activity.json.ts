import type { APIRoute } from 'astro';
export const prerender = false;
export const GET: APIRoute = async () => {
  try {
    const res = await fetch('https://hooks.the40thieves.dev/activity.json', {
      redirect: 'manual',
      signal: AbortSignal.timeout(3500),
    });
    if (res.status === 200) {
      const data = await res.json<{ at?: unknown; rows?: unknown }>();
      const age = typeof data.at === 'string' ? Date.now() - Date.parse(data.at) : NaN;
      // KV and the hooks cache can outlive a stopped refresh. A stale snapshot
      // should trip the external status check and leave the built page intact.
      if (age >= -60_000 && age < 900_000 && Array.isArray(data.rows) && data.rows.length > 0) {
        const ttl = Math.min(60, Math.floor((900_000 - age) / 1000));
        return Response.json(data, {
          headers: { 'cache-control': 'public, max-age=' + String(ttl) },
        });
      }
    }
  } catch {
    // Leave the build snapshot in place during an outage.
  }
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
