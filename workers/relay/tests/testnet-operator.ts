// Test-only entry point for a stopped preview. No route in either Worker.
// The operator targets a single simulated journal entry from the local test runner.
import { PreviewLedger } from '../src/testnet-ledger.ts';

interface Env {
  PREVIEW_METER: DurableObjectNamespace;
  SIMULATED_TRANSACTION: string;
}

export class PreviewMeter {
  private readonly ledger: PreviewLedger;
  private readonly transaction: string;
  constructor(state: DurableObjectState, env: Env) {
    this.ledger = new PreviewLedger(state.storage.kv);
    this.transaction = env.SIMULATED_TRANSACTION;
  }
  fetch() {
    const transaction = this.transaction;
    if (!/^SIMULATED-[a-f0-9-]{36}$/.test(transaction)) return new Response(null, { status: 400 });
    const events = [{ transaction, micros: 5000 }];
    const before = this.ledger.reconcile(events);
    if (before.mismatches || before.reserved) return Response.json(before, { status: 409 });
    const refunded = this.ledger.refund(transaction);
    return Response.json({ before, refunded, after: this.ledger.reconcile(events) });
  }
}

export default {
  fetch(request: Request, env: Env) {
    if (
      request.method !== 'POST' ||
      request.url !== 'http://127.0.0.1:8794/drill' ||
      request.headers.has('origin')
    )
      return new Response(null, { status: 404 });
    return env.PREVIEW_METER.getByName('sepolia-extract').fetch(request);
  },
};
