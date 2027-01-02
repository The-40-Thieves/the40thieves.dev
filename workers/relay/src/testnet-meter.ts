import { checkout, recorded } from './testnet-checkout.ts';
import { PreviewLedger } from './testnet-ledger.ts';

// Same single-owner SQLite storage pattern as the relay quota counter, local binding only.
export class PreviewMeter {
  private handler?: ReturnType<typeof checkout>;
  private readonly state: DurableObjectState;
  constructor(state: DurableObjectState) {
    this.state = state;
  }
  async fetch(request: Request) {
    this.handler ??= checkout(() => recorded, new PreviewLedger(this.state.storage.kv));
    return (await this.handler)(request);
  }
}
