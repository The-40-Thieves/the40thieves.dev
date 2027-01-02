// Local preview only. This module never imports an RPC client or a remote facilitator.
import { x402ResourceServer, type FacilitatorClient } from '@x402/core/server';
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from '@x402/core/http';
import {
  isUptoPermit2Payload,
  PERMIT2_ADDRESS,
  uptoPermit2WitnessTypes,
  x402UptoPermit2ProxyAddress,
} from '@x402/evm';
import { UptoEvmScheme } from '@x402/evm/upto/server';
import { isAddressEqual, verifyTypedData, type Address } from 'viem';
import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts';

export const network = 'eip155:84532';
export const asset = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
export const path = '/alexandria/testnet/extract';
const temporary = () => privateKeyToAddress(generatePrivateKey());

export async function createProtocol() {
  const receiver = temporary(),
    facilitator = temporary();
  const mock: FacilitatorClient = {
    getSupported() {
      return Promise.resolve({
        kinds: [
          { scheme: 'upto', network, x402Version: 2, extra: { facilitatorAddress: facilitator } },
        ],
        extensions: [],
        signers: {},
      });
    },
    async verify(payment, quote) {
      const p = payment.payload;
      if (!isUptoPermit2Payload(p)) return { isValid: false };
      const a = p.permit2Authorization;
      const now = Math.floor(Date.now() / 1000);
      if (
        a.permitted.amount !== quote.amount ||
        !isAddressEqual(a.permitted.token, asset) ||
        !isAddressEqual(a.witness.to, receiver) ||
        !isAddressEqual(a.witness.facilitator, facilitator) ||
        !isAddressEqual(a.spender, x402UptoPermit2ProxyAddress) ||
        BigInt(a.witness.validAfter) > BigInt(now) ||
        BigInt(a.deadline) <= BigInt(now) ||
        BigInt(a.deadline) > BigInt(now + quote.maxTimeoutSeconds + 5)
      )
        return { isValid: false };
      const ok = await verifyTypedData({
        address: a.from,
        domain: { name: 'Permit2', chainId: 84532, verifyingContract: PERMIT2_ADDRESS },
        types: uptoPermit2WitnessTypes,
        primaryType: 'PermitWitnessTransferFrom',
        message: {
          permitted: { token: a.permitted.token, amount: BigInt(a.permitted.amount) },
          spender: a.spender,
          nonce: BigInt(a.nonce),
          deadline: BigInt(a.deadline),
          witness: {
            to: a.witness.to,
            facilitator: a.witness.facilitator,
            validAfter: BigInt(a.witness.validAfter),
          },
        },
        signature: p.signature,
      });
      return { isValid: ok, payer: a.from };
    },
    settle(payment, quote) {
      if (!isUptoPermit2Payload(payment.payload)) throw Error('Invalid simulated payment');
      return Promise.resolve({
        success: true,
        transaction: 'SIMULATED-' + crypto.randomUUID(),
        network,
        amount: quote.amount,
        payer: payment.payload.permit2Authorization.from,
      });
    },
  };
  const server = new x402ResourceServer(mock).register(network, new UptoEvmScheme());
  await server.initialize();
  const [terms] = await server.buildPaymentRequirements({
    scheme: 'upto',
    network,
    payTo: receiver,
    price: { asset, amount: '10000', extra: {} },
    maxTimeoutSeconds: 120,
  });
  if (!terms) throw Error('No testnet payment terms');
  const resource = {
    url: 'http://127.0.0.1:8794' + path,
    description: 'Simulated Alexandria public extraction. Base Sepolia test USDC only.',
    mimeType: 'application/json',
  };
  const offer = await server.createPaymentRequiredResponse([terms], resource);
  const extension = 'payment-identifier';
  offer.extensions = {
    ...offer.extensions,
    [extension]: {
      info: { required: false },
      schema: {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        required: ['required'],
        properties: {
          required: { type: 'boolean' },
          id: { type: 'string', minLength: 16, maxLength: 128, pattern: '^[a-zA-Z0-9_-]+$' },
        },
      },
    },
  };
  const headers = { 'cache-control': 'private, no-store' };
  return {
    challenge: () =>
      Response.json(
        { simulation: true, maximumMicros: 10000 },
        {
          status: 402,
          headers: { ...headers, 'PAYMENT-REQUIRED': encodePaymentRequiredHeader(offer) },
        },
      ),
    async authorize(raw: string) {
      if (!raw || raw.length > 16384) return;
      const payment = decodePaymentSignatureHeader(raw);
      if (
        payment.x402Version !== 2 ||
        payment.resource?.url !== resource.url ||
        !server.findMatchingRequirements([terms], payment) ||
        !isUptoPermit2Payload(payment.payload)
      )
        return;
      const ext = payment.extensions?.[extension] as
        { info?: { id?: unknown; required?: unknown } } | null | undefined;
      const identifier = ext?.info?.id;
      if (
        ext !== undefined &&
        (typeof ext?.info?.required !== 'boolean' ||
          (identifier === undefined
            ? ext.info.required
            : typeof identifier !== 'string' || !/^[a-zA-Z0-9_-]{16,128}$/.test(identifier)))
      )
        return;
      const verified = await server.verifyPayment(payment, terms);
      if (!verified.isValid || !verified.payer) return;
      const auth = payment.payload.permit2Authorization;
      const payer = verified.payer.toLowerCase() as Address;
      return {
        payer,
        identifier: typeof identifier === 'string' ? identifier : undefined,
        id: payer + '-' + BigInt(auth.nonce).toString(),
        simulate: async (micros: number) => {
          if (!Number.isSafeInteger(micros) || micros <= 0 || micros > Number(terms.amount))
            throw Error('Over limit');
          const receipt = await server.settlePayment(payment, terms, undefined, undefined, {
            amount: String(micros),
          });
          if (
            !receipt.success ||
            receipt.network !== network ||
            receipt.amount !== String(micros) ||
            !receipt.transaction.startsWith('SIMULATED-')
          )
            throw Error('Simulation mismatch');
          return { header: encodePaymentResponseHeader(receipt), transaction: receipt.transaction };
        },
      };
    },
  };
}
