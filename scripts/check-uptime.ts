import { setTimeout as sleep } from 'node:timers/promises';

// Keep the scheduled check independent of package installs, credentials and the deploy pipeline.
const home = 'https://the40thieves.dev/';
const docs = 'https://docs.the40thieves.dev/reliquary-tc';
type Health = (body: Record<string, unknown>) => boolean;

function json(healthy: Health) {
  return (text: string) => {
    const body: unknown = JSON.parse(text);
    return (
      !!body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      healthy(body as Record<string, unknown>)
    );
  };
}

function canonical(html: string) {
  const tag = html.match(/<link(?=\s)[^>]*?\srel\s*=\s*["']canonical["'][^>]*>/i)?.[0];
  return tag?.match(/\shref\s*=\s*["']([^"']+)["']/i)?.[1];
}

export const checks = [
  { url: home, valid: (text: string) => /<main[\s>]/i.test(text) && canonical(text) === home },
  { url: docs, valid: (text: string) => canonical(text) === docs },
  {
    url: home + 'healthz',
    valid: json((b) => b.status === 'ok' && typeof b.commit === 'string' && b.commit.length > 0),
  },
  {
    url: home + 'mcp/healthz',
    valid: json(
      (b) =>
        b.ok === true &&
        typeof b.generated_at === 'string' &&
        Number.isFinite(Date.parse(b.generated_at)),
    ),
  },
  { url: 'https://hooks.the40thieves.dev/healthz', valid: json((b) => b.ok === true) },
  {
    url: 'https://relay.the40thieves.dev/v1/healthz',
    valid: json((b) => b.ok === true && b.configured === true && b.paused === false),
  },
];

type Check = (typeof checks)[number];

async function probe(check: Check, request: typeof fetch): Promise<string | null> {
  try {
    const response = await request(check.url, {
      signal: AbortSignal.timeout(10_000),
      redirect: 'manual',
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return `HTTP ${String(response.status)}`;
    }
    const text = await response.text();
    return check.valid(text) ? null : 'unexpected response';
  } catch (error) {
    // Never send provider response bodies or exception messages to the public workflow log.
    if (error instanceof SyntaxError) return 'invalid JSON';
    if (error instanceof Error && error.name === 'TimeoutError') return 'timeout';
    return 'request failed';
  }
}

export async function checkUptime(
  request: typeof fetch = fetch,
  delay: (ms: number) => Promise<void> = sleep,
) {
  return Promise.all(
    checks.map(async (check) => {
      let error = await probe(check, request);
      let attempts = 1;
      while (error && attempts < 3) {
        await delay(10_000);
        attempts++;
        error = await probe(check, request);
      }
      return { url: check.url, error, attempts };
    }),
  );
}

if (import.meta.main) {
  for (const { url, error, attempts } of await checkUptime()) {
    const line = `${url} — ${error ?? 'OK'} (attempt ${String(attempts)})`;
    if (error) {
      console.error(line);
      process.exitCode = 1;
    } else {
      console.log(line);
    }
  }
}
