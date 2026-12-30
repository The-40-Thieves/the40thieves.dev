export const STATSIG_INITIALIZE = 'https://featureassets.org/v1/initialize';

// Only a browser client key may be rendered into the public HTML.
export function statsigKey(value: unknown): string | undefined {
  return typeof value === 'string' && /^client-[A-Za-z0-9_-]+$/.test(value) ? value : undefined;
}
