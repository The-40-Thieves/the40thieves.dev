export const HUB = 'https://the40thieves.dev';
export const SANDBOX = 'https://sandbox.the40thieves.dev';
// Inline these two lists to keep connect-src closed. CI checks schema parity.
export const fromSandbox = ['v1:ready'];
export const fromHub = ['v1:dark', 'v1:light'];

// The two disjoint enum branches are the entire wire format. No payloads or free text.
/**
 * @param {MessageEvent<unknown>} event
 * @param {Window|null} peer
 * @param {typeof HUB | typeof SANDBOX} origin
 */
export function accepts(event, peer, origin) {
  const allowed = origin === SANDBOX ? fromSandbox : fromHub;
  if (
    !peer ||
    event.source !== peer ||
    event.origin !== origin ||
    event.ports.length !== 0 ||
    typeof event.data !== 'string' ||
    !allowed.includes(event.data)
  ) {
    console.warn('Ignored an unexpected playground message.');
    return false;
  }
  return true;
}
