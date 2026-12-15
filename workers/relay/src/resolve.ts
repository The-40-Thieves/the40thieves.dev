import { isPublicAddress } from './address.ts';

/** Decides whether a host may be dialled: `ok: true` only when every address it resolves to is public. */
export type Resolver = (host: string) => Promise<{ ok: true } | { ok: false }>;

const DOH_URL = 'https://cloudflare-dns.com/dns-query';
const DOH_TIMEOUT_MS = 5_000;
const MAX_TTL_MS = 300_000;
const MIN_TTL_MS = 30_000;
const FAILED_LOOKUP_TTL_MS = 30_000;

const TYPE_A = 1;
const TYPE_AAAA = 28;

interface Verdict {
  ok: boolean;
  /** How long this verdict may be reused. */
  ttlMs: number;
}

/** The address records of one DoH answer, or null when the lookup failed in any way. */
async function lookup(
  fetchFn: typeof fetch,
  host: string,
  type: 'A' | 'AAAA',
): Promise<{ addresses: string[]; ttlMs: number } | null> {
  try {
    const url = `${DOH_URL}?${new URLSearchParams({ name: host, type }).toString()}`;
    const response = await fetchFn(url, {
      headers: { accept: 'application/dns-json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(DOH_TIMEOUT_MS),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return null;
    }
    const answer: unknown = await response.json();
    if (typeof answer !== 'object' || answer === null) return null;
    const { Status, Answer } = answer as { Status?: unknown; Answer?: unknown };
    if (Status !== 0) return null;
    if (Answer === undefined) return { addresses: [], ttlMs: MIN_TTL_MS };
    if (!Array.isArray(Answer)) return null;
    const addresses: string[] = [];
    let ttlMs = MAX_TTL_MS;
    for (const record of Answer as unknown[]) {
      if (typeof record !== 'object' || record === null) return null;
      const {
        type: recordType,
        data,
        TTL,
      } = record as { type?: unknown; data?: unknown; TTL?: unknown };
      if (typeof recordType !== 'number' || typeof data !== 'string') return null;
      // An alias in the chain can expire before its final address.
      const lifetime =
        typeof TTL === 'number' && Number.isSafeInteger(TTL) && TTL >= 0 ? TTL * 1000 : MIN_TTL_MS;
      ttlMs = Math.min(ttlMs, lifetime);
      // CNAME and every other record type are not addresses; only A and AAAA are judged.
      if (recordType === TYPE_A || recordType === TYPE_AAAA) addresses.push(data);
    }
    // Empty and alias-only answers give no address lifetime for this family.
    return { addresses, ttlMs: addresses.length ? Math.max(MIN_TTL_MS, ttlMs) : MIN_TTL_MS };
  } catch {
    return null;
  }
}

async function judge(fetchFn: typeof fetch, host: string): Promise<Verdict> {
  const [a, aaaa] = await Promise.all([lookup(fetchFn, host, 'A'), lookup(fetchFn, host, 'AAAA')]);
  if (a === null || aaaa === null) return { ok: false, ttlMs: FAILED_LOOKUP_TTL_MS };
  const addresses = [...a.addresses, ...aaaa.addresses];
  if (addresses.length === 0) return { ok: false, ttlMs: FAILED_LOOKUP_TTL_MS };
  // Keep empty families in the minimum. Rechecking a single-stack host after 30 s
  // lets us catch a newly added non-public address in the previously empty family.
  return { ok: addresses.every(isPublicAddress), ttlMs: Math.min(a.ttlMs, aaaa.ttlMs) };
}

/**
 * Resolves a host over Cloudflare DNS-over-HTTPS and fails closed: any lookup error, any record that is not a
 * public address, or no address record at all gives `ok: false`. Verdicts are cached per host in the closure
 * for the shortest answer TTL bounded to 30–300 s. Unusable lookups are cached for 30 s.
 */
export function createDohResolver(deps: { fetch: typeof fetch; now: () => number }): Resolver {
  interface Entry {
    result?: { ok: true } | { ok: false };
    expiresAt: number;
  }
  const cache = new Map<string, Entry>();
  return async (host) => {
    const key = host.toLowerCase();
    const startedAt = deps.now();
    const hit = cache.get(key);
    if (hit?.result && startedAt < hit.expiresAt) return hit.result;
    // Each miss owns a distinct entry, even if two requests start in the same millisecond.
    // A later miss replaces this entry before either request can publish a verdict.
    const entry: Entry = { expiresAt: startedAt };
    cache.set(key, entry);
    const verdict = await judge(deps.fetch, key);
    if (cache.get(key)?.result?.ok === false) return { ok: false };
    entry.result = verdict.ok ? { ok: true } : { ok: false };
    // Time waiting for the slower family must not extend the first answer's lifetime.
    entry.expiresAt = startedAt + verdict.ttlMs;
    return entry.result;
  };
}
