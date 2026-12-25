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

/** Only a fully validated publication, including an empty one, ends retries. */
async function readEvidence(
  kv: KvReader,
  manifest: Manifest,
  docs: LoadedDocsIndex,
): Promise<{ pages: EvidencePage[]; complete: boolean } | undefined> {
  if (manifest.generated_at !== docs.generated_at) return undefined;
  try {
    const text = await kv.get('guide-passages.json');
    if (!text) return undefined;
    const value: unknown = JSON.parse(text);
    if (
      !value ||
      typeof value !== 'object' ||
      !('generated_at' in value) ||
      value.generated_at !== manifest.generated_at ||
      !('pages' in value) ||
      !Array.isArray(value.pages)
    )
      return undefined;
    const pages = value.pages.filter(validPage);
    // Distinguish a corrupt file from a valid result filtered to zero listed guides.
    if (value.pages.length && !pages.length) return undefined;
    const listed = new Set(manifest.projects.filter((p) => p.listed && p.page).map((p) => p.slug));
    return {
      complete: pages.length === value.pages.length,
      pages: pages.filter((p) => listed.has(p.id.split('/')[0] ?? '')),
    };
  } catch {
    return undefined;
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
  sequence: number;
  excerpts?: { pages: EvidencePage[]; complete: boolean; sequence: number };
}
let cache: Snapshot | undefined;
let sequence = 0;

async function readData(kv: KvReader, expiresAt: number): Promise<Snapshot> {
  // Capture start order before the first await, even for identical timestamps.
  const started = ++sequence;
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
  return { manifest: parsed.data, docs, expiresAt, sequence: started };
}

async function loadEvidence(kv: KvReader, snapshot: Snapshot): Promise<EvidencePage[]> {
  if (snapshot.excerpts?.complete) return snapshot.excerpts.pages;
  const started = ++sequence;
  const result = await readEvidence(kv, snapshot.manifest, snapshot.docs);
  // Other requests can finish during the read. A complete publication always
  // wins. Partial rows keep citations usable while later calls retry.
  const current = snapshot.excerpts;
  if (result) {
    const preferred =
      !current ||
      (result.complete !== current.complete ? result.complete : started > current.sequence);
    if (preferred) snapshot.excerpts = { ...result, sequence: started };
  }
  if (snapshot.excerpts?.complete) return snapshot.excerpts.pages;
  // A successful partial read is authoritative for its caller, even when empty.
  return result?.pages ?? current?.pages ?? [];
}

/** Concurrent cache misses read independently. Only share completed snapshots. */
export async function loadData(kv: KvReader, now = Date.now()): Promise<McpData> {
  if (!cache || cache.expiresAt <= now) {
    const loaded = await readData(kv, now + DATA_TTL_MS);
    // A slower, older read must not replace a more recent refresh.
    if (!cache || loaded.sequence > cache.sequence) cache = loaded;
  }
  const snapshot = cache;
  const { manifest, docs } = snapshot;
  return {
    manifest,
    docs,
    evidence: () => loadEvidence(kv, snapshot),
  };
}

/** Tests only: forget the cached documents. */
export function resetDataCache(): void {
  cache = undefined;
}
