import { failureText, routeRequest } from './relay.ts';
import type { TrySource, TryResult } from './sources.ts';

// Shared by the playground and its page tools for this document only. Never
// retain the query or replay a request when the deadline passes.
let openAlexUntil = 0;
const listeners = new Set<() => void>();

export function watchOpenAlex(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function openAlexDeadline() {
  return new Date(openAlexUntil).toISOString();
}

// RFC 9110 §5.6.7. Normalize both obsolete HTTP dates before parsing so
// asctime is UTC and a two-digit year doesn't use the browser's fixed pivot.
function httpDate(value: string, now: number): number {
  const modern = /^[A-Za-z]{3}, (\d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2}) GMT$/.exec(value);
  const old = /^[A-Za-z]+, (\d{2})-([A-Za-z]{3})-(\d{2}) (\d{2}:\d{2}:\d{2}) GMT$/.exec(value);
  const asc = /^[A-Za-z]{3} ([A-Za-z]{3}) ( \d|\d{2}) (\d{2}:\d{2}:\d{2}) (\d{4})$/.exec(value);
  let parts = modern?.[1];
  if (asc) parts = `${asc[2].trim().padStart(2, '0')} ${asc[1]} ${asc[4]} ${asc[3]}`;
  if (old) {
    const cutoff = new Date(now);
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() + 50);
    const year = cutoff.getUTCFullYear();
    let full = year - ((year - Number(old[3])) % 100);
    const format = () => `${old[1]} ${old[2]} ${String(full)} ${old[4]}`;
    if (Date.parse(format() + ' GMT') > cutoff.getTime()) full -= 100;
    parts = format();
  }
  if (!parts) return NaN;
  const parsed = new Date(parts + ' GMT');
  return parsed.toUTCString().slice(5, -4) === parts ? parsed.getTime() : NaN;
}

function retryDeadline(header: string | null, now: number): number {
  const value = header?.trim() ?? '';
  const date = /^\d+$/.test(value) ? now + Number(value) * 1000 : httpDate(value, now);
  // A malformed header gets a minute. Bound even valid outliers to one
  // daily quota cycle so they cannot disable a long-lived tab indefinitely.
  if (!Number.isFinite(new Date(date).getTime())) return now + 60_000;
  return Math.min(now + 86_400_000, Math.max(now, date));
}

export class OpenAlexLimit extends Error {
  get retryAt() {
    return openAlexDeadline();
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
  if (openAlex && Date.now() < openAlexUntil) throw new OpenAlexLimit('OpenAlex rate limited');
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
    for (const listener of listeners) listener();
    throw new OpenAlexLimit('OpenAlex rate limited');
  }
  if (!response.ok)
    throw new Error(failureText(response.status, response.headers.get('retry-after')));
  return source.parse(await response.text(), limit);
}
