import { failureText, routeRequest } from './relay.ts';
import type { TrySource, TryResult } from './sources.ts';

// Shared by the playground and its page tools for this document only. Never
// retain the query or replay a request when the deadline passes.
let openAlexUntil = 0;

function retryDeadline(header: string | null, now: number): number {
  const value = header?.trim() ?? '';
  const date = /^\d+$/.test(value)
    ? now + Number(value) * 1000
    : /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value)
      ? Date.parse(value)
      : NaN;
  // A missing or invalid header must not disable a source indefinitely.
  return Number.isFinite(new Date(date).getTime()) ? Math.max(now, date) : now + 60_000;
}

export class OpenAlexLimit extends Error {
  readonly retryAt: string;

  constructor(until: number) {
    const date = new Date(until);
    super(`Rate limited. Try again after ${date.toLocaleString()}.`);
    this.retryAt = date.toISOString();
  }
}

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
  const openAlex = source.name === 'openalex';
  if (openAlex && Date.now() < openAlexUntil) throw new OpenAlexLimit(openAlexUntil);
  const timeout = AbortSignal.timeout(20_000);
  const response = await fetcher(url, {
    ...init,
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (openAlex && response.status === 429) {
    // Overlapping responses may arrive in any order. Honor the longest wait.
    openAlexUntil = Math.max(
      openAlexUntil,
      retryDeadline(response.headers.get('retry-after'), Date.now()),
    );
    throw new OpenAlexLimit(openAlexUntil);
  }
  if (!response.ok)
    throw new Error(failureText(response.status, response.headers.get('retry-after')));
  return source.parse(await response.text(), limit);
}
