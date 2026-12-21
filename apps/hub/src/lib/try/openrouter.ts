// Only the original playground tab holds the verifier and exchanges the one-use code.
// The returning tab never receives the key. No storage, opener or backend is needed.
import { CHANNEL, PARAM } from './openrouter-return.ts';

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

export async function prepareSignIn() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const callback = new URL('/alexandria/try/', location.origin);
  callback.searchParams.set(PARAM, state);
  const url = new URL('https://openrouter.ai/auth');
  url.searchParams.set('callback_url', callback.href);
  url.searchParams.set('code_challenge', base64url(new Uint8Array(digest)));
  url.searchParams.set('code_challenge_method', 'S256');

  return async (cancel: AbortSignal): Promise<string> => {
    cancel.throwIfAborted();
    const channel = new BroadcastChannel(CHANNEL + state);
    // noopener does not give us a window handle, even for a successful open.
    // Bound both the wait for a callback and the subsequent exchange.
    const deadline = new AbortController();
    const signal = AbortSignal.any([cancel, deadline.signal]);
    const timer = window.setTimeout(() => {
      deadline.abort(new DOMException('Sign-in expired', 'TimeoutError'));
    }, 5 * 60_000);
    let onAbort: (() => void) | undefined;
    const pending = new Promise<string>((resolve, reject) => {
      onAbort = () => {
        reject(signal.reason instanceof Error ? signal.reason : new Error('Cancelled'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
      channel.onmessage = (event: MessageEvent<unknown>) => {
        if (event.origin !== location.origin) return;
        const { data } = event;
        if (typeof data !== 'string' || !data || data.length > 2048)
          reject(new Error('Authorization declined'));
        else resolve(data);
      };
      window.open(url.href, '_blank', 'noopener,noreferrer');
    });
    try {
      const code = await pending;
      channel.close();
      const response = await fetch('https://openrouter.ai/api/v1/auth/keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal,
        body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
      });
      if (!response.ok) throw new Error('Exchange failed');
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== 'object' ||
        !('key' in result) ||
        typeof result.key !== 'string' ||
        !/^sk-or-\S+$/.test(result.key)
      )
        throw new Error('Missing OpenRouter key');
      return result.key;
    } finally {
      window.clearTimeout(timer);
      if (onAbort) signal.removeEventListener('abort', onAbort);
      channel.close();
    }
  };
}
