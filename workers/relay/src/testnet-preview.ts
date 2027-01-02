// This entry is only referenced from wrangler.testnet.jsonc. No production bindings.
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from '@x402/core/http';
import { UptoEvmScheme } from '@x402/evm/upto/client';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
export { PreviewMeter } from './testnet-meter.ts';
import { asset, network, path } from './testnet-payments.ts';

const origin = 'http://127.0.0.1:8794';
const home = '/alexandria/testnet/';
type LocalEnv = { PREVIEW_METER: DurableObjectNamespace };
let signer: UptoEvmScheme | undefined;
const usd = (micros: number) => (micros / 1000000).toFixed(4);
type Receipt = { transaction: string; chargedMicros: number; credits: number };
function page(receipt?: Receipt) {
  const main = receipt
    ? '<p class="eyebrow">Simulated receipt</p><h1>' +
      usd(receipt.chargedMicros) +
      ' test USDC</h1><p>One public page. No funds moved.</p><dl><dt>Reported credits</dt><dd>' +
      String(receipt.credits) +
      '</dd><dt>Unused authorization</dt><dd>' +
      usd(10000 - receipt.chargedMicros) +
      '</dd></dl><code>' +
      receipt.transaction +
      '</code><a href="' +
      home +
      '">Back to preview</a>'
    : '<p class="eyebrow">Alexandria / Public web</p><h1>Extract one page</h1><p>Try a recorded Firecrawl extraction of the IANA example domains page. Only the site-funded credit counts.</p><dl><dt>One credit</dt><dd>0.0050 test USDC</dd><dt>Maximum authorization</dt><dd>0.0100 test USDC</dd></dl><form action="' +
      home +
      'simulate" method="post"><button>Simulate payment →</button></form>';
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Alexandria · Testnet checkout</title><style>
 *{box-sizing:border-box}body{margin:auto;max-width:660px;padding:clamp(1.3rem,6vw,3rem);color:#f6f4ee;background:#090e14;font:16px/1.55 Inter,Segoe UI,system-ui,sans-serif}header,dl{display:flex;justify-content:space-between;gap:1em;flex-wrap:wrap}header{align-items:center;margin-bottom:10vh}strong{letter-spacing:-.04em;font-size:1.15rem}main{padding:clamp(1.2rem,5vw,2.25rem);border:1px solid #31404a;border-radius:18px;background:#101921}h1{line-height:1.1;font-size:clamp(2rem,6vw,3rem);letter-spacing:-.05em;margin:.4em 0}p,dt{color:#b9c6ce}.eyebrow,span,code{font:13px/1.6 ui-monospace,monospace;letter-spacing:.03em;color:#91eac6;overflow-wrap:anywhere}span{border:1px solid #346556;padding:.25em .7em;border-radius:4px}dl{display:grid;grid-template-columns:1fr auto;border-block:1px solid #304049;padding:1.4em 0;margin:1.8em 0}dd{margin:0;text-align:right;font-weight:600;font-variant-numeric:tabular-nums}button,a{display:block;width:100%;border:0;border-radius:8px;padding:.9em;background:#91eac6;color:#092522;font:inherit;font-weight:650;text-align:center;cursor:pointer;text-decoration:none;margin-top:1.4em}button:hover,a:hover{background:#bcf8dc}:focus-visible{outline:3px solid white;outline-offset:4px}footer{margin:1.6em auto;color:#a1b3c1;font-size:.92em}
 </style></head><body><header><strong>The 40 Thieves</strong><span>Base Sepolia · x402</span></header><main>${main}</main><footer>Local simulation with a temporary signer. No real wallet, provider calls or blockchain transactions. Rates are illustrative.</footer></body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      },
    },
  );
}
export default {
  async fetch(request: Request, env: LocalEnv) {
    const url = new URL(request.url);
    if (url.origin !== origin || url.search) return new Response(null, { status: 404 });
    if (url.pathname === home && request.method === 'GET') return page();
    const meter = env.PREVIEW_METER.getByName('sepolia-extract');
    const handler = (req: Request) => meter.fetch(req);
    if (url.pathname === path) return handler(request);
    if (
      url.pathname !== home + 'simulate' ||
      request.method !== 'POST' ||
      request.headers.get('origin') !== origin
    )
      return new Response(null, { status: 403 });
    const challenge = await handler(new Request(origin + path, { method: 'POST' }));
    const offer = decodePaymentRequiredHeader(challenge.headers.get('payment-required') ?? '');
    const terms = offer.accepts[0];
    if (
      !terms ||
      terms.network !== network ||
      terms.asset !== asset ||
      terms.amount !== '10000' ||
      terms.scheme !== 'upto'
    )
      return new Response(null, { status: 400 });
    signer ??= new UptoEvmScheme(privateKeyToAccount(generatePrivateKey()));
    const token = encodePaymentSignatureHeader({
      ...(await signer.createPaymentPayload(2, terms)),
      resource: offer.resource,
      accepted: terms,
      extensions: { 'payment-identifier': { info: { required: false, id: crypto.randomUUID() } } },
    });
    const response = await handler(
      new Request(origin + path, { method: 'POST', headers: { 'payment-signature': token } }),
    );
    if (!response.ok) return response;
    return page(await response.json<Receipt>());
  },
};
