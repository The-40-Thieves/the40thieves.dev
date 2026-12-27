import policy from '../../../../security/headers.policy.json' with { type: 'json' };

export const prerender = false;

// This public feed is generated on demand. Share the static policy without
// opting in unrelated Worker responses such as private stack lookups.
const contentSignal = policy.headers.find(
  (rule) => rule.name === 'Content-Signal' && rule.classes.includes('static'),
)?.value;

function hasSnapshot(data: unknown): data is { at: string; rows: unknown[] } {
  return (
    data !== null &&
    typeof data === 'object' &&
    'at' in data &&
    typeof data.at === 'string' &&
    'rows' in data &&
    Array.isArray(data.rows) &&
    data.rows.length > 0
  );
}

export async function GET(): Promise<Response> {
  try {
    const res = await fetch('https://hooks.the40thieves.dev/activity.json', {
      redirect: 'manual',
      signal: AbortSignal.timeout(3500),
    });
    if (res.status === 200) {
      const data: unknown = await res.json();
      const age = hasSnapshot(data) ? Date.now() - Date.parse(data.at) : NaN;
      // KV and the hooks cache can outlive a stopped refresh. A stale snapshot
      // should trip the external status check and leave the built page intact.
      if (age >= -60_000 && age < 900_000) {
        const ttl = Math.min(60, Math.floor((900_000 - age) / 1000));
        return Response.json(data, {
          headers: {
            'cache-control': 'public, max-age=' + String(ttl),
            ...(contentSignal ? { 'Content-Signal': contentSignal } : {}),
          },
        });
      }
    }
  } catch {
    // Leave the build snapshot in place during an outage.
  }
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
