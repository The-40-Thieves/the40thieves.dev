import { loadDocsIndex, type LoadedDocsIndex } from '@the40thieves/manifest';
import { validPage, type EvidencePage } from '@the40thieves/manifest/evidence';
import { manifestSchema, type Manifest } from '@the40thieves/schemas';
import { z } from 'zod';

/** The read side of the KV binding; the fake in the tests implements the same shape. */
export interface KvReader {
  get(key: string): Promise<string | null>;
}

/** Everything the tools read: the catalog, Markdown twins and optional published excerpts. */
export interface McpData {
  manifest: Manifest;
  docs: LoadedDocsIndex;
  evidence?: () => Promise<EvidencePage[]>;
}

/** Optional during upgrades. Never serve another release's passages. */
export async function readEvidence(
  kv: KvReader,
  manifest: Manifest,
  docs: LoadedDocsIndex,
): Promise<EvidencePage[]> {
  if (manifest.generated_at !== docs.generated_at) return [];
  try {
    const text = await kv.get('guide-passages.json');
    if (!text) return [];
    const value: unknown = JSON.parse(text);
    if (
      !value ||
      typeof value !== 'object' ||
      !('generated_at' in value) ||
      value.generated_at !== manifest.generated_at ||
      !('pages' in value) ||
      !Array.isArray(value.pages)
    )
      return [];
    const listed = new Set(manifest.projects.filter((p) => p.listed && p.page).map((p) => p.slug));
    return value.pages.filter(validPage).filter((p) => listed.has(p.id.split('/')[0] ?? ''));
  } catch {
    return [];
  }
}

export const MANIFEST_KEY = 'manifest.json';
export const DOCS_INDEX_KEY = 'docs-index.json';
/** How long one isolate keeps the parsed documents before reading KV again. */
export const DATA_TTL_MS = 60_000;

/** KV has no usable documents yet (first deploy) or an upload that does not validate. */
export class DataError extends Error {
  override readonly name = 'DataError';
}

// Never put a pending promise or a request's KV reader in the isolate cache.
// A navigation can end that request before its I/O settles.
interface Snapshot {
  manifest: Manifest;
  docs: LoadedDocsIndex;
  expiresAt: number;
  excerpts?: EvidencePage[];
}
let cache: Snapshot | undefined;

async function readData(kv: KvReader, expiresAt: number): Promise<Snapshot> {
  const [manifestText, docsText] = await Promise.all([
    kv.get(MANIFEST_KEY),
    kv.get(DOCS_INDEX_KEY),
  ]);
  if (manifestText === null) throw new DataError(`${MANIFEST_KEY} is not in KV`);
  if (docsText === null) throw new DataError(`${DOCS_INDEX_KEY} is not in KV`);
  const parsed = manifestSchema.safeParse(JSON.parse(manifestText));
  if (!parsed.success) {
    throw new DataError(`${MANIFEST_KEY} is not valid\n${z.prettifyError(parsed.error)}`);
  }
  let docs: LoadedDocsIndex;
  try {
    docs = loadDocsIndex(JSON.parse(docsText));
  } catch (error) {
    throw new DataError(`${DOCS_INDEX_KEY} is not valid`, { cause: error });
  }
  return { manifest: parsed.data, docs, expiresAt };
}

/** Concurrent cache misses read independently. Only share completed snapshots. */
export async function loadData(kv: KvReader, now = Date.now()): Promise<McpData> {
  if (!cache || cache.expiresAt <= now) {
    const loaded = await readData(kv, now + DATA_TTL_MS);
    // A slower, older read must not replace a more recent refresh.
    if (!cache || loaded.expiresAt > cache.expiresAt) cache = loaded;
  }
  const snapshot = cache;
  const { manifest, docs } = snapshot;
  return {
    manifest,
    docs,
    evidence: async () => {
      if (snapshot.excerpts) return snapshot.excerpts;
      const pages = await readEvidence(kv, manifest, docs);
      return (snapshot.excerpts ??= pages);
    },
  };
}

/** Tests only: forget the cached documents. */
export function resetDataCache(): void {
  cache = undefined;
}
