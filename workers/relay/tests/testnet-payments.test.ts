import { describe, expect, it } from 'vitest';
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from '@x402/core/http';
import { UptoEvmScheme } from '@x402/evm/upto/client';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { asset, network, createProtocol } from '../src/testnet-payments.ts';

describe('offline x402 protocol', () => {
  it('negotiates only Base Sepolia, verifies a disposable signer and simulates a partial amount', async () => {
    const server = await createProtocol();
    const challenge = server.challenge();
    expect(challenge.status).toBe(402);
    const offer = decodePaymentRequiredHeader(challenge.headers.get('payment-required') ?? '');
    const terms = offer.accepts[0];
    if (!terms) throw Error('Missing terms');
    expect(offer.accepts).toHaveLength(1);
    expect(terms).toMatchObject({ network, asset, amount: '10000', scheme: 'upto' });
    const wallet = privateKeyToAccount(generatePrivateKey());
    const client = new UptoEvmScheme(wallet);
    const signed = await client.createPaymentPayload(2, terms);
    const payload = { ...signed, accepted: terms, resource: offer.resource };
    const token = encodePaymentSignatureHeader(payload);
    const grant = await server.authorize(token);
    if (!grant) throw Error('Missing authorization');
    expect(grant.payer).toBe(wallet.address.toLowerCase());
    expect((await grant.simulate(1000)).transaction).toMatch(/^SIMULATED-/);
    await expect(grant.simulate(10001)).rejects.toThrow();
    const wrong = encodePaymentSignatureHeader({
      ...payload,
      accepted: { ...terms, network: 'eip155:8453' },
    });
    expect(await server.authorize(wrong)).toBeUndefined();
  });
});
