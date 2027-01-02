import { it, expect } from 'vitest';
import { UptoEvmScheme } from '@x402/evm/upto/client';
import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from '@x402/core/http';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { billable, checkout, recorded } from '../src/testnet-checkout.ts';
import { path, network } from '../src/testnet-payments.ts';

const url = 'http://127.0.0.1:8794' + path;
const post = (token?: string) =>
  new Request(url, { method: 'POST', headers: token ? { 'payment-signature': token } : {} });
async function sign(
  handler: Awaited<ReturnType<typeof checkout>>,
  wallet = privateKeyToAccount(generatePrivateKey()),
) {
  const offer = decodePaymentRequiredHeader(
    (await handler(post())).headers.get('payment-required') ?? '',
  );
  const accepted = offer.accepts[0];
  if (!accepted) throw Error('Missing offer');
  const signed = await new UptoEvmScheme(wallet).createPaymentPayload(2, accepted);
  return encodePaymentSignatureHeader({ ...signed, accepted, resource: offer.resource });
}
it('does no work before authorization, then coalesces concurrent retries and returns one itemized receipt', async () => {
  let calls = 0;
  const handler = await checkout(() => {
    calls++;
    return recorded;
  });
  expect((await handler(post('bad'))).status).toBe(402);
  expect(
    (
      await handler(
        new Request(url, { method: 'POST', body: '', headers: { 'Content-Length': '0' } }),
      )
    ).status,
  ).toBe(402);
  expect((await handler(new Request(url, { method: 'POST', body: 'unexpected' }))).status).toBe(
    400,
  );
  expect(
    (await handler(new Request('https://the40thieves.dev' + path, { method: 'POST' }))).status,
  ).toBe(404);
  const token = await sign(handler);
  expect(calls).toBe(0);
  const res = await Promise.all([handler(post(token)), handler(post(token)), handler(post(token))]);
  const values = await Promise.all(res.map((r) => r.json()));
  expect(values[0]).toMatchObject({
    simulation: true,
    credits: 1,
    chargedMicros: 5000,
    maximumMicros: 10000,
  });
  expect(values[1]).toEqual(values[0]);
  expect(values[2]).toEqual(values[0]);
  expect(calls).toBe(1);
  expect(decodePaymentResponseHeader(res[0].headers.get('payment-response') ?? '')).toMatchObject({
    network,
    amount: '5000',
    success: true,
  });
});
it('meters provider cache credits separately from visitor keys and local hits', async () => {
  expect(billable({ ...recorded, cache: 'provider' })).toBe(5000);
  for (const item of [
    { ...recorded, operatorFunded: false },
    { ...recorded, cache: 'local' as const },
    { ...recorded, credits: 0 },
  ]) {
    const handler = await checkout(() => item);
    const r = await handler(post(await sign(handler)));
    expect(r.headers.has('payment-response')).toBe(false);
    expect(await r.json()).toMatchObject({ chargedMicros: 0 });
  }
});
it('rejects unknown, excessive, partial or failed usage without settlement', async () => {
  for (const credits of [-1, 0.5, NaN, 3, Infinity]) {
    const handler = await checkout(() => ({ ...recorded, credits }));
    const r = await handler(post(await sign(handler)));
    expect(r.status).toBe(502);
    expect(r.headers.has('payment-response')).toBe(false);
  }
  const handler = await checkout(() => {
    throw Error('offline');
  });
  expect((await handler(post(await sign(handler)))).status).toBe(502);
});
it('reserves the maximum under concurrency and enforces per-payer and total caps', async () => {
  let n = 0;
  const handler = await checkout(() => {
    n++;
    return { ...recorded, credits: 2 };
  });
  const wallet = privateKeyToAccount(generatePrivateKey());
  const tokens = await Promise.all([
    sign(handler, wallet),
    sign(handler, wallet),
    sign(handler, wallet),
  ]);
  const results = await Promise.all(tokens.map((t) => handler(post(t))));
  expect(results.map((r) => r.status).sort()).toEqual([200, 200, 429]);
  for (let i = 0; i < 3; i++) expect((await handler(post(await sign(handler)))).status).toBe(200);
  expect((await handler(post(await sign(handler)))).status).toBe(429);
  expect(n).toBe(5);
});
