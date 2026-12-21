import { failureText, routeRequest } from './relay.ts';
import type { TrySource, TryResult } from './sources.ts';

/** One path for public, keyless lookups from the playground and its browser tools. */
export async function searchDirect(
  source: TrySource,
  query: string,
  limit: number,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<TryResult[]> {
  if (source.route !== 'browser-direct' || source.key)
    throw new Error('Choose a public browser source.');
  const { url, init } = routeRequest(source, source.request(query, limit), null);
  if (new URL(url).origin !== 'https://' + source.host)
    throw new Error('Unexpected source origin.');
  const timeout = AbortSignal.timeout(20_000);
  const response = await fetcher(url, {
    ...init,
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok)
    throw new Error(failureText(response.status, response.headers.get('retry-after')));
  return source.parse(await response.text(), limit);
}
