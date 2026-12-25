import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import {
  mail,
  origin,
  subscribe,
  subscriptions,
  validToken,
  verifyChallenge,
} from '../lib/subscriptions.ts';

export const prerender = false;
const key = String(import.meta.env.PUBLIC_RELEASE_SITEKEY ?? '');
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'strict-origin',
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
};
function result(message: string, status = 200, form = '') {
  return new Response(
    `<!doctype html><html lang="en"><head><title>Release email · The 40 Thieves</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/release-email.css"></head><body><main><a href="/projects/">← The 40 Thieves</a><h1>Release email</h1><p>${message}</p>${form}<a href="/changelog/">Browse releases →</a></main></body></html>`,
    { status, headers },
  );
}
export const ALL: APIRoute = async ({ request, url }) => {
  const unavailable = () =>
    result('Release email is unavailable. You can still follow releases via RSS.', 503);
  const invalid = () => result('This link is invalid or has expired.', 400);
  if (url.origin !== origin || !env.NEON_RELEASE_SIGNUP_URL) return unavailable();
  try {
    const store = subscriptions(env.NEON_RELEASE_SIGNUP_URL);
    const stop = url.searchParams.get('stop');
    const confirm = url.searchParams.get('confirm');
    const token = stop ?? confirm;
    if (token !== null && (!validToken(token) || (stop && confirm))) return invalid();
    if (request.method === 'GET') {
      if (token)
        return result(
          stop
            ? 'Stop receiving releases for this project?'
            : 'Confirm release updates for this project.',
          200,
          `<form method="post"><button>${stop ? 'Unsubscribe' : 'Confirm subscription'}</button></form>`,
        );
      const project = url.searchParams.get('project') ?? '';
      if (
        !env.RELEASE_SENDER ||
        !env.RELEASE_RESEND_KEY ||
        !env.RELEASE_TURNSTILE_SECRET ||
        !env.RELEASE_LIMIT ||
        !/^[-\w]+$/.test(key)
      )
        return unavailable();
      if (
        !/^[a-z0-9-]+$/.test(project) ||
        !(await getCollection('projects')).some((p) => p.data.listed && p.data.slug === project)
      )
        return invalid();
      return result(
        'Get new releases of ' +
          project +
          ' by email. Confirm within 24 hours. Your address is stored for this project only and removed when you unsubscribe.',
        200,
        `<form method="post"><input type="hidden" name="project" value="${project}"><label>Email address<input type="email" required autocomplete="email" maxlength="254" name="email"></label><div class="cf-turnstile" data-sitekey="${key}" data-action="subscribe" data-size="flexible"></div><button>Send confirmation</button></form><script async defer src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script>`,
      );
    }
    if (request.method !== 'POST') return result('Use the subscription form.', 405);
    if (stop) {
      await store.stop(stop);
      return result('Unsubscribed. No further updates will be sent for this subscription.');
    }
    if (request.headers.get('origin') !== origin) return result('Use the form on this site.', 403);
    if (confirm)
      return (await store.confirm(confirm))
        ? result('Subscription confirmed. You’ll receive future releases.')
        : invalid();
    const {
      RELEASE_TURNSTILE_SECRET: secret,
      RELEASE_RESEND_KEY: api,
      RELEASE_SENDER: from,
      RELEASE_LIMIT: limit,
    } = env;
    if (!secret || !api || !from || !limit || !key) return unavailable();
    if (!(await limit.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })).success)
      return result('Try again in a minute.', 429);
    const length = Number(request.headers.get('content-length'));
    if (
      !Number.isSafeInteger(length) ||
      length < 1 ||
      length > 8192 ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded'
    )
      return invalid();
    const listed = new Set(
      (await getCollection('projects')).filter((p) => p.data.listed).map((p) => p.data.slug),
    );
    const status = await subscribe(
      new URLSearchParams(await request.text()),
      listed,
      store,
      (t) => verifyChallenge(secret, t),
      (address, project, proof) =>
        mail(
          api,
          from,
          address,
          'Confirm releases for ' + project,
          'Confirm within 24 hours at ' +
            origin +
            '/subscription?confirm=' +
            proof +
            '\n\nIf you did not request this, you can ignore this email.',
          'confirm-' + proof,
        ),
    );
    return status === 202
      ? result('Check your inbox for a confirmation link if you’re new to this list.', 202)
      : result('Check your address and complete the verification.', status);
  } catch {
    return unavailable();
  }
};
