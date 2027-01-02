import event from './testnet-firecrawl.json' with { type: 'json' };
import { ceiling as max, PreviewLedger, type Receipt } from './testnet-ledger.ts';
import { createProtocol, network, path } from './testnet-payments.ts';

// Simulated prices in millionths of one test USDC. No live provider credentials.
const perCredit = 5000;
export type Extraction = {
  source: string;
  title: string;
  credits: number;
  operatorFunded: boolean;
  cache: 'local' | 'provider' | 'miss';
};
export function billable(item: Extraction) {
  if (!item.operatorFunded || item.cache === 'local') return 0;
  if (!Number.isSafeInteger(item.credits) || item.credits < 0 || item.credits * perCredit > max)
    throw Error('Unconfirmed or excessive usage');
  return item.credits * perCredit;
}

const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
function reject(status: number, error: string) {
  return Response.json({ simulation: true, error }, { status, headers });
}
// Sanitized warm IANA observation from Alexandria's page-recovery-2026-12-30 fixture.
// It is a replay, never a fresh provider bill or authority to charge real money.
export function replayUsage(row: typeof event): Extraction {
  if (
    row.engine !== 'firecrawl' ||
    row.url !== 'https://www.iana.org/help/example-domains' ||
    row.finalUrl !== row.url ||
    row.http !== 200 ||
    row.origin !== 200 ||
    typeof row.match !== 'boolean' ||
    !row.match ||
    row.cache !== 'hit' ||
    row.hash !== event.hash
  )
    throw Error('Unconfirmed preview event');
  const item: Extraction = {
    source: row.url,
    title: 'IANA-managed Reserved Domains',
    credits: row.credits,
    cache: 'provider',
    operatorFunded: true,
  };
  billable(item);
  return item;
}
export const recorded = replayUsage(event);

function reply(receipt: Receipt) {
  return Response.json(receipt.body, {
    headers: { ...headers, ...(receipt.header ? { 'PAYMENT-RESPONSE': receipt.header } : {}) },
  });
}
export async function checkout(
  run: () => Extraction | Promise<Extraction>,
  ledger = new PreviewLedger(),
) {
  const protocol = await createProtocol();
  const active = new Map<string, Promise<Receipt | undefined>>();
  async function execute(
    key: string,
    simulate: (amount: number) => Promise<{ header: string; transaction: string }>,
  ) {
    let receipt: Receipt;
    try {
      const item = await run();
      const actual = billable(item);
      const payment = actual ? await simulate(actual) : undefined;
      receipt = {
        body: {
          simulation: true,
          network,
          asset: 'test USDC',
          source: item.source,
          title: item.title,
          credits: item.credits,
          cache: item.cache,
          rateMicros: perCredit,
          maximumMicros: max,
          chargedMicros: actual,
          transaction: payment?.transaction ?? null,
        },
        header: payment?.header,
      };
    } catch {
      ledger.finish(key);
      return;
    }
    ledger.finish(key, receipt);
    return receipt;
  }
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    if (url.origin !== 'http://127.0.0.1:8794' || url.pathname !== path || url.search)
      return reject(404, 'Not available');
    if (
      request.method !== 'POST' ||
      (request.body !== null && request.headers.get('content-length') !== '0')
    )
      return reject(400, 'Expected an empty POST');
    const token = request.headers.get('payment-signature');
    if (!token) return protocol.challenge();
    const grant = await protocol.authorize(token).catch(() => undefined);
    if (!grant) return protocol.challenge();
    const entry = ledger.reserve(grant.payer, grant.id, grant.identifier);
    if (entry.kind === 'conflict')
      return reject(409, 'Authorization already associated with a different payment');
    if (entry.kind === 'cap') return reject(429, 'Preview spending or request cap');
    const failed = () => reject(502, 'Usage unconfirmed or simulation failed. No charge.');
    if (entry.kind === 'existing') {
      if (entry.entry.state === 'refunded') return reject(409, 'Simulated payment refunded');
      if (entry.entry.receipt) return reply(entry.entry.receipt);
      const task = active.get(entry.key);
      if (!task)
        return entry.entry.state === 'reserved'
          ? reject(409, 'Unresolved reservation. Reconcile before retry.')
          : failed();
      const receipt = await task;
      return receipt ? reply(receipt) : failed();
    }
    const task = execute(entry.key, grant.simulate);
    active.set(entry.key, task);
    try {
      const receipt = await task;
      return receipt ? reply(receipt) : failed();
    } finally {
      active.delete(entry.key);
    }
  };
}
