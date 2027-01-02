import { expect, it } from 'vitest';
import { billable, recorded, replayUsage } from '../src/testnet-checkout.ts';
import event from '../src/testnet-firecrawl.json' with { type: 'json' };

it('replays the observed one-credit provider cache hit and never prices a local cache hit', () => {
  expect(recorded).toMatchObject({ cache: 'provider', credits: 1, source: event.url });
  expect(billable(recorded)).toBe(5000);
  expect(billable({ ...recorded, cache: 'local' })).toBe(0);
  expect(billable({ ...recorded, operatorFunded: false })).toBe(0);
});

it('rejects unrelated, failed, unconfirmed or over-ceiling observations before settlement', () => {
  for (const change of [
    { engine: 'exa' },
    { url: 'https://example.org' },
    { finalUrl: 'https://example.org' },
    { http: 503 },
    { origin: 403 },
    { match: false },
    { cache: 'unknown' },
    { hash: 'other' },
    { credits: NaN },
    { credits: 1.5 },
    { credits: -1 },
    { credits: 3 },
  ])
    expect(() => replayUsage({ ...event, ...change })).toThrow();
});
