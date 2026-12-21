// Only the original playground tab holds the verifier and exchanges the one-use code.
// The returning tab never receives the key. No storage, opener or backend is needed.
const CHANNEL = 'alexandria:openrouter:';
const PARAM = 'openrouter';
const VALID_STATE = /^[A-Za-z0-9_-]{43}$/;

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

  return async (signal: AbortSignal): Promise<string> => {
    signal.throwIfAborted();
    const channel = new BroadcastChannel(CHANNEL + state);
    try {
      const code = await new Promise<string>((resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            reject(new Error('Cancelled'));
          },
          { once: true },
        );
        channel.onmessage = ({ data }: MessageEvent<unknown>) => {
          channel.close();
          if (typeof data !== 'string' || !data || data.length > 2048)
            reject(new Error('Authorization declined'));
          else resolve(data);
        };
        window.open(url.href, '_blank', 'noopener,noreferrer');
      });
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
      channel.close();
    }
  };
}

/** Return only the authorization code to the tab waiting on this unpredictable channel. */
export function returnFromSignIn(params: URLSearchParams) {
  const state = params.get(PARAM);
  if (state === null) return;
  if (!VALID_STATE.test(state) || typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(CHANNEL + state);
  channel.postMessage(params.has('error') ? null : params.get('code'));
  channel.close();
  window.close();
}
