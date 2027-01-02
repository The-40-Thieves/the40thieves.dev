import {
  decodePaymentRequiredHeader,
  encodePaymentSignatureHeader,
  decodePaymentResponseHeader,
} from '@x402/core/http';
import { UptoEvmScheme } from '@x402/evm/upto/client';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { unstable_dev } from 'wrangler';
import { mkdtempSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const persistTo = mkdtempSync(join(tmpdir(), 'alexandria-sim-'));
const start = (transaction) =>
  unstable_dev(transaction ? 'tests/testnet-operator.ts' : 'src/testnet-preview.ts', {
    vars: transaction ? { SIMULATED_TRANSACTION: transaction } : {},
    persist: true,
    persistTo,
    config: 'wrangler.testnet.jsonc',
    local: true,
    ip: '127.0.0.1',
    port: 8794,
    experimental: { disableExperimentalWarning: true },
    logLevel: 'error',
  });

let worker = await start();
try {
  // Wrangler forwards the original URL. Keep the exact origin checked by both local Workers.
  const origin = 'http://127.0.0.1:8794';
  const extract = new URL('/alexandria/testnet/extract', origin);
  const r = await worker.fetch(extract, { method: 'POST' });
  console.log('challenge', r.status, r.headers.has('payment-required'));
  if (r.status !== 402) throw Error('missing 402');
  const offer = decodePaymentRequiredHeader(r.headers.get('payment-required'));
  const terms = offer.accepts[0];
  if (terms.network !== 'eip155:84532' || terms.amount !== '10000')
    throw Error('wrong network or ceiling');
  const signer = new UptoEvmScheme(privateKeyToAccount(generatePrivateKey()));
  const identifier = crypto.randomUUID();
  const extensions = { 'payment-identifier': { info: { required: false, id: identifier } } };
  const token = encodePaymentSignatureHeader({
    extensions,
    ...(await signer.createPaymentPayload(2, terms)),
    resource: offer.resource,
    accepted: terms,
  });
  const hits = await Promise.all(
    Array.from({ length: 2 }, () =>
      worker.fetch(extract, { method: 'POST', headers: { 'payment-signature': token } }),
    ),
  );
  const receipts = hits.map((h) => decodePaymentResponseHeader(h.headers.get('payment-response')));
  console.log(
    'transport',
    hits[0].status,
    receipts[0].network,
    receipts[0].amount,
    receipts[0].transaction === receipts[1].transaction,
  );
  if (receipts[0].amount !== '5000' || receipts[0].transaction !== receipts[1].transaction)
    throw Error('receipt mismatch');

  if (!receipts[0].transaction.startsWith('SIMULATED-') || hits.some((h) => !h.ok))
    throw Error('expected simulated responses');
  await worker.stop();
  worker = await start();
  const next = await worker.fetch(extract, { method: 'POST' });
  const nextOffer = decodePaymentRequiredHeader(next.headers.get('payment-required'));
  const nextTerms = nextOffer.accepts[0];
  if (nextTerms.network !== 'eip155:84532' || nextTerms.amount !== '10000')
    throw Error('invalid restart terms');
  const resigned = encodePaymentSignatureHeader({
    ...(await signer.createPaymentPayload(2, nextTerms)),
    accepted: nextTerms,
    resource: nextOffer.resource,
    extensions,
  });
  const retry = await worker.fetch(extract, {
    method: 'POST',
    headers: { 'payment-signature': resigned },
  });
  if (!retry.ok || (await retry.json()).transaction !== receipts[0].transaction)
    throw Error('restart changed receipt');
  console.log('same receipt after restart and re-signing');
  const first = await hits[0].json();
  assert.equal(first.cache, 'provider');
  assert.equal(first.credits, 1);
  assert.equal(first.chargedMicros, 5000);
  assert.equal(first.transaction, receipts[0].transaction);
  for (const amount of [5000, 0]) {
    await worker.stop();
    worker = await start(first.transaction);
    const op = await worker.fetch(new URL('/drill', origin), { method: 'POST' });
    assert.equal(op.status, 200);
    const report = await op.json();
    assert.deepEqual(report.before, {
      gross: 5000,
      refunded: 5000 - amount,
      net: amount,
      reserved: 0,
      mismatches: 0,
    });
    assert.equal(report.refunded, amount);
    assert.deepEqual(report.after, {
      gross: 5000,
      refunded: 5000,
      net: 0,
      reserved: 0,
      mismatches: 0,
    });
  }
  await worker.stop();
  worker = await start();
  const fresh = await worker.fetch(extract, { method: 'POST' });
  assert.equal(fresh.status, 402);
  const offer3 = decodePaymentRequiredHeader(fresh.headers.get('payment-required'));
  const terms3 = offer3.accepts[0];
  assert.equal(terms3.network, 'eip155:84532');
  assert.equal(terms3.amount, '10000');
  const refundedRetry = encodePaymentSignatureHeader({
    ...(await signer.createPaymentPayload(2, terms3)),
    accepted: terms3,
    resource: offer3.resource,
    extensions,
  });
  const denied = await worker.fetch(extract, {
    method: 'POST',
    headers: { 'payment-signature': refundedRetry },
  });
  assert.equal(denied.status, 409);
  assert.match((await denied.json()).error, /refunded/);
  assert.equal(denied.headers.has('payment-response'), false);
  console.log(
    'Provider hit reconciled, exactly one persisted refund, zero net, refunded retry refused',
  );
  const summary = await worker.fetch(new URL('/alexandria/testnet/simulate', origin), {
    method: 'POST',
    headers: { origin },
  });
  if (!summary.ok || !(await summary.text()).includes('0.0050 test USDC'))
    throw Error('missing preview receipt');
} finally {
  await worker.stop();
  rmSync(persistTo, { recursive: true, force: true, maxRetries: 5 });
}
