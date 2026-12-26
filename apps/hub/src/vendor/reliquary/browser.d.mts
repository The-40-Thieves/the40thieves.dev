// Browser API consumed by the sample vault. See public/reliquary/NOTICE.txt.
export function buildIndex(
  notes: readonly { path: string; body: string }[],
): Promise<(query: string, limit?: number) => { path: string; score: number }[]>;
