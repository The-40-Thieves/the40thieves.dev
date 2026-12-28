import type { PageToolRegistration } from '../webmcp/model-context.ts';
import { OpenAlexLimit, searchDirect } from './direct.ts';
import { DIRECT_SOURCES, type TryResult } from './sources.ts';
import { tierFor } from './tier.ts';

const error = (message: string) => ({ isError: true, message });

function field(input: unknown, key: string): string {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== 1 ||
    !Object.hasOwn(input, key)
  )
    return '';
  const value = (input as Record<string, unknown>)[key];
  return typeof value === 'string' ? value.trim() : '';
}

/** Page lifetime only. No access to the visitor's form, storage, relay or model. */
export function libraryTools(fetcher: typeof fetch): Omit<PageToolRegistration, 'annotations'>[] {
  const sources = DIRECT_SOURCES;
  const latest = new Map<string, TryResult>();
  let sequence = 0;
  let searching = false;
  return [
    {
      name: 'search_library',
      description:
        'Search OpenAlex, Crossref and Europe PMC directly for public works. Send only public search terms. Use read_source with a returned reference for its abstract.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['query'],
        properties: { query: { type: 'string', minLength: 1, maxLength: 500 } },
      },
      async execute(input, options) {
        const query = field(input, 'query');
        if (!query || query.length > 500)
          return error('Provide a public query of 1–500 characters.');
        if (searching) return error('A search is already running.');
        searching = true;
        try {
          const limit = tierFor(navigator.deviceMemory).perSource;
          const batches = await Promise.allSettled(
            sources.map((source) => searchDirect(source, query, limit, fetcher, options?.signal)),
          );
          if (options?.signal?.aborted) return error('Search cancelled.');
          const unavailable = sources
            .filter((_, i) => batches[i]?.status === 'rejected')
            .map((source) => source.name);
          const guidance: { retryAt?: { openalex: string } } = {};
          for (const batch of batches) {
            if (batch.status === 'rejected' && batch.reason instanceof OpenAlexLimit)
              guidance.retryAt = { openalex: batch.reason.retryAt };
          }
          if (unavailable.length === sources.length)
            return {
              ...error('All public sources are unavailable. Try again later.'),
              ...guidance,
            };
          // Failed and cancelled lookups must not invalidate the last usable references.
          latest.clear();
          const results = batches
            .flatMap((batch) => (batch.status === 'fulfilled' ? batch.value : []))
            .map((row) => {
              const reference = 'work-' + String(++sequence);
              latest.set(reference, row);
              return {
                reference,
                source: row.source,
                title: row.title,
                year: row.year,
                url: row.url,
              };
            });
          return { results, unavailable, ...guidance };
        } finally {
          searching = false;
        }
      },
    },
    {
      name: 'read_source',
      description:
        'Read a work and its abstract from the latest successful search_library results. Accepts a result reference only. Never opens a URL.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['reference'],
        properties: { reference: { type: 'string', pattern: '^work-[0-9]+$' } },
      },
      execute(input) {
        const item = latest.get(field(input, 'reference'));
        return Promise.resolve(
          item
            ? { ...item, authors: [...item.authors] }
            : error('Use a reference from the latest successful search_library results.'),
        );
      },
    },
  ];
}
