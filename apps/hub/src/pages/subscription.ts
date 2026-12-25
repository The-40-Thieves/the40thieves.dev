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
    "default-src 'none'; style-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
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
    if (request.method === 'GET') {
      const action = url.searchParams.get('action');
      if (action === 'confirm' || action === 'stop') {
        return result(
          action === 'stop'
            ? 'Stop receiving releases for this project?'
            : 'Confirm release updates for this project.',
          200,
          `<form method="post" action="/subscription" data-action="${action}"><input autocomplete="off" type="hidden" name="${action}"><button disabled>${action === 'stop' ? 'Unsubscribe' : 'Confirm subscription'}</button></form><noscript>Enable JavaScript to use this private link.</noscript><script defer src="/release-email.js"></script>`,
        );
      }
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
        `<form method="post"><input type="hidden" name="project" value="${project}"><label>Email address<input type="email" required autocomplete="email" maxlength="254" name="email"></label><div class="cf-turnstile" data-sitekey="${key}" data-action="subscribe" data-size="flexible" data-callback="readyToSubscribe" data-expired-callback="resetChallenge" data-error-callback="resetChallenge" data-timeout-callback="resetChallenge"></div><button disabled>Send confirmation</button><p role="status">Complete verification to continue.</p><a href="/subscription?project=${project}">Restart verification</a></form><script defer src="/release-email.js"></script><script defer src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script>`,
      );
    }
    if (request.method !== 'POST') return result('Use the subscription form.', 405);
    if (request.headers.get('origin') !== origin) return result('Use the form on this site.', 403);
    const length = Number(request.headers.get('content-length'));
    if (
      !Number.isSafeInteger(length) ||
      length < 1 ||
      length > 8192 ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded'
    )
      return invalid();
    const form = new URLSearchParams(await request.text());
    const stop = form.get('stop'),
      confirm = form.get('confirm');
    if (stop !== null || confirm !== null) {
      if ((stop !== null && confirm !== null) || !validToken(stop ?? confirm ?? ''))
        return invalid();
      if (stop) {
        await store.stop(stop);
        return result('Unsubscribed. No further updates will be sent for this subscription.');
      }
      const member = await store.confirm(confirm ?? '');
      return member
        ? result(
            'Subscription confirmed. You’ll receive future releases.',
            200,
            '<p><a href="/subscription?action=stop#' +
              member +
              '">Unsubscribe from this project</a></p>',
          )
        : invalid();
    }
    const {
      RELEASE_TURNSTILE_SECRET: secret,
      RELEASE_RESEND_KEY: api,
      RELEASE_SENDER: from,
      RELEASE_LIMIT: limit,
    } = env;
    if (!secret || !api || !from || !limit || !key) return unavailable();
    if (!(await limit.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })).success)
      return result('Try again in a minute.', 429);
    const listed = new Set(
      (await getCollection('projects')).filter((p) => p.data.listed).map((p) => p.data.slug),
    );
    const deliveryId = 'confirm-' + crypto.randomUUID();
    const status = await subscribe(
      form,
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
            '/subscription?action=confirm#' +
            proof +
            '\n\nIf you did not request this, you can ignore this email.',
          deliveryId,
        ),
    );
    if (status === 'uncertain')
      return result(
        'Confirmation may already be on its way. Check your inbox and spam folder. If nothing arrives, try again in 15 minutes.',
        202,
        '<a href="/subscription?project=' +
          encodeURIComponent(form.get('project') ?? '') +
          '">Return to signup</a>',
      );
    return status === 202
      ? result('Check your inbox for a confirmation link if you’re new to this list.', 202)
      : result(
          'Check your address and complete the verification.',
          status,
          '<a href="/subscription?project=' +
            encodeURIComponent(form.get('project') ?? '') +
            '">Try again</a>',
        );
  } catch {
    return unavailable();
  }
};
