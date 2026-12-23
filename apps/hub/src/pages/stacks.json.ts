import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { stackRequest, stackStore } from '../lib/stack-api.ts';

export const prerender = false;

export const ALL: APIRoute = async ({ request }) => {
  const unavailable = () =>
    new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  // PR aliases must never read or write the production stack store.
  if (
    !['the40thieves.dev', '127.0.0.1', 'localhost', '[::1]'].includes(new URL(request.url).hostname)
  )
    return unavailable();
  if (!env.NEON_STACKS_URL || !env.STACK_LIMIT) return unavailable();
  try {
    const key = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (!(await env.STACK_LIMIT.limit({ key })).success)
      return new Response(null, {
        status: 429,
        headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
      });
    return await stackRequest(request, stackStore(env.NEON_STACKS_URL));
  } catch {
    return unavailable();
  }
};
