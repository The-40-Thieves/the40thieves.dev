import type { APIRoute } from 'astro';
export const prerender = false;
export const GET: APIRoute = async () => {
  try {
    const res = await fetch('https://hooks.the40thieves.dev/activity.json', {
      redirect: 'manual',
      signal: AbortSignal.timeout(3500),
    });
    if (res.status === 200)
      return Response.json(await res.json(), {
        headers: { 'cache-control': 'public, max-age=60' },
      });
  } catch {
    // Leave the build snapshot in place during an outage.
  }
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
