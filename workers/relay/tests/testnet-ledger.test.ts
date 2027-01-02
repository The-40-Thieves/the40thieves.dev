import { it, expect } from 'vitest';
import { UptoEvmScheme } from '@x402/evm/upto/client';
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from '@x402/core/http';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { PreviewLedger } from '../src/testnet-ledger.ts';
import { checkout, recorded } from '../src/testnet-checkout.ts';
import { path } from '../src/testnet-payments.ts';

const db = () => {
  const data = new Map<string, unknown>();
  return {
    // Mirror the generic SyncKvStorage.get<T> signature in this structured-clone fake.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
    get: <T>(key: string) => structuredClone(data.get(key)) as T | undefined,
    put: (key: string, value: unknown) => {
      data.set(key, structuredClone(value));
    },
  };
};
const post = (token?: string) =>
  new Request('http://127.0.0.1:8794' + path, {
    method: 'POST',
    headers: token ? { 'payment-signature': token } : {},
  });
const wallet = () => new UptoEvmScheme(privateKeyToAccount(generatePrivateKey()));
async function sign(
  handler: Awaited<ReturnType<typeof checkout>>,
  signer: UptoEvmScheme,
  id: string,
) {
  const offer = decodePaymentRequiredHeader(
    (await handler(post())).headers.get('payment-required') ?? '',
  );
  expect(offer.extensions).toHaveProperty('payment-identifier');
  const terms = offer.accepts[0];
  if (!terms) throw Error('No offer');
  return encodePaymentSignatureHeader({
    ...(await signer.createPaymentPayload(2, terms)),
    accepted: terms,
    resource: offer.resource,
    extensions: { 'payment-identifier': { info: { required: false, id } } },
  });
}
it('same payer and identifier share a receipt after re-signing and restarting, then refund once', async () => {
  const kv = db(),
    signer = wallet(),
    id = crypto.randomUUID();
  let calls = 0;
  const runner = () => {
    calls++;
    return recorded;
  };
  const first = await checkout(runner, new PreviewLedger(kv));
  const a = await sign(first, signer, id),
    b = await sign(first, signer, id);
  expect(a).not.toBe(b);
  const [r, s] = await Promise.all([first(post(a)), first(post(b))]);
  expect(r.status).toBe(200);
  expect(r.headers.get('payment-response')).toBe(s.headers.get('payment-response'));
  const { transaction } = await r.json<{ transaction: string }>();
  const ledger = new PreviewLedger(kv);
  const second = await checkout(runner, ledger);
  const again = await second(post(await sign(second, signer, id)));
  expect(await again.json()).toMatchObject({ transaction });
  expect(calls).toBe(1);
  const event = { transaction, micros: 5000 };
  expect(ledger.reconcile([event])).toEqual({
    gross: 5000,
    net: 5000,
    refunded: 0,
    mismatches: 0,
    reserved: 0,
  });
  expect(ledger.reconcile([]).mismatches).toBe(1);
  expect(ledger.reconcile([event, event]).mismatches).toBe(1);
  expect(ledger.reconcile([{ ...event, micros: 200 }]).mismatches).toBe(1);
  expect(ledger.refund(transaction)).toBe(5000);
  expect(new PreviewLedger(kv).refund(transaction)).toBe(0);
  expect(new PreviewLedger(kv).reconcile([event])).toMatchObject({
    net: 0,
    refunded: 5000,
    mismatches: 0,
  });
  expect((await second(post(await sign(second, signer, id)))).status).toBe(409);
  expect((await second(post(await sign(second, wallet(), id)))).status).toBe(200);
  expect(calls).toBe(2);
});
it('enforces the optional payment ID format and does not run unconfirmed work', async () => {
  const handler = await checkout(() => recorded);
  for (const id of ['short', '.'.repeat(30), 'a'.repeat(129)]) {
    expect((await handler(post(await sign(handler, wallet(), id)))).status).toBe(402);
  }
});
it('unresolved reservations survive restart and double use cannot reset the cap', () => {
  const kv = db();
  const first = new PreviewLedger(kv);
  expect(first.reserve('A', 'A-1', 'id1').kind).toBe('new');
  const ledger = new PreviewLedger(kv);
  expect(ledger.reserve('A', 'A-1', 'id2').kind).toBe('conflict');
  expect(ledger.reserve('A', 'A-2', 'id1').kind).toBe('existing');
  expect(ledger.reserve('A', 'A-2', 'id3').kind).toBe('conflict');
  expect(ledger.reserve('A', 'A-3', 'id3').kind).toBe('new');
  expect(ledger.reserve('A', 'A-4', 'id4').kind).toBe('cap');
  expect(ledger.reconcile([]).reserved).toBe(20000);
});
