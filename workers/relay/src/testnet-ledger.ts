// The preview has one fixed extraction, network and asset. All values are test USDC micros.
// A single SQLite-backed Durable Object owns the bounded local journal. No signed payloads.
export const ceiling = 10000;
export type Receipt = {
  body: {
    chargedMicros: number;
    transaction: string | null;
    credits: number;
    [key: string]: unknown;
  };
  header?: string | undefined;
};
type Entry = {
  payer: string;
  state: 'reserved' | 'failed' | 'settled' | 'refunded';
  receipt?: Receipt;
};
type Snapshot = { entries: Map<string, Entry>; nonces: Map<string, string> };
type Storage = Pick<SyncKvStorage, 'get' | 'put'>;
const storageKey = 'sepolia:extract:v1';
export class PreviewLedger {
  private readonly data: Snapshot;
  private readonly kv: Storage | undefined;
  constructor(kv?: Storage) {
    this.kv = kv;
    this.data = kv?.get<Snapshot>(storageKey) ?? { entries: new Map(), nonces: new Map() };
  }
  private save() {
    this.kv?.put(storageKey, this.data);
  }
  reserve(payer: string, nonce: string, identifier?: string) {
    const { entries, nonces } = this.data;
    const key = identifier ? payer + ':payment:' + identifier : payer + ':nonce:' + nonce;
    const used = nonces.get(nonce);
    if (used && used !== key) return { kind: 'conflict' } as const;
    if (!used && nonces.size >= 400) return { kind: 'cap' } as const;
    const existing = entries.get(key);
    if (existing) {
      if (!used) {
        nonces.set(nonce, key);
        this.save();
      }
      return { kind: 'existing', key, entry: existing } as const;
    }
    let total = 0,
      spent = 0;
    for (const entry of entries.values()) {
      const amount =
        entry.state === 'reserved'
          ? ceiling
          : entry.state === 'settled'
            ? (entry.receipt?.body.chargedMicros ?? 0)
            : 0;
      total += amount;
      if (entry.payer === payer) spent += amount;
    }
    if (entries.size >= 100 || spent + ceiling > 20000 || total + ceiling > 50000)
      return { kind: 'cap' } as const;
    entries.set(key, { payer, state: 'reserved' });
    nonces.set(nonce, key);
    this.save();
    return { kind: 'new', key } as const;
  }
  finish(key: string, receipt?: Receipt) {
    const row = this.data.entries.get(key);
    if (!row || row.state !== 'reserved') throw Error('No pending reservation');
    if (receipt) {
      const { chargedMicros, transaction } = receipt.body;
      if (
        !Number.isSafeInteger(chargedMicros) ||
        chargedMicros < 0 ||
        chargedMicros > ceiling ||
        (chargedMicros === 0
          ? transaction !== null || !!receipt.header
          : !transaction?.startsWith('SIMULATED-') || !receipt.header)
      )
        throw Error('Invalid simulated receipt');
      row.receipt = receipt;
    }
    row.state = receipt ? 'settled' : 'failed';
    this.save();
  }
  // Offline operator exercise only. No public refund route and no movement of funds.
  refund(transaction: string) {
    const row = Array.from(this.data.entries.values()).find(
      (e) => e.receipt?.body.transaction === transaction,
    );
    if (!row || row.state !== 'settled' || !row.receipt?.body.chargedMicros) return 0;
    row.state = 'refunded';
    this.save();
    return row.receipt.body.chargedMicros;
  }
  reconcile(events: readonly { transaction: string; micros: number }[]) {
    const pending = new Map<string, number>();
    let gross = 0,
      refunded = 0,
      reserved = 0;
    for (const row of this.data.entries.values()) {
      if (row.state === 'reserved') reserved += ceiling;
      const body = row.receipt?.body;
      if (!body?.transaction) continue;
      if (pending.has(body.transaction)) throw Error('Duplicate receipt');
      pending.set(body.transaction, body.chargedMicros);
      gross += body.chargedMicros;
      if (row.state === 'refunded') refunded += body.chargedMicros;
    }
    let mismatches = 0;
    for (const e of events) {
      if (!pending.has(e.transaction) || pending.get(e.transaction) !== e.micros) mismatches++;
      pending.delete(e.transaction);
    }
    return {
      gross,
      refunded,
      net: gross - refunded,
      reserved,
      mismatches: mismatches + pending.size,
    };
  }
}
