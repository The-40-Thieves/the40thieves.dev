import { benchmarkPath } from '@the40thieves/manifest';
import type { ProjectEntry } from '@the40thieves/schemas';

export const benchmarks = {
  'alexandria-mcp': {
    name: 'Alexandria MCP',
    title: 'Source',
    accent: 'routing',
    date: '2026-09-02',
    revision: '61d8d746e1e76ed71d3e7b93b8bababab97e4ab8',
    summary: 'How often did the router find the expected sources among its first 20 suggestions?',
    measure: 'Recall at 20',
    score: 0.955,
    interpretation:
      'Across 66 scored queries, the first 20 suggestions included 95.5% of the expected sources on average.',
    metrics: [
      {
        label: 'Recall at 5',
        value: '92.7%',
        detail: 'Average share of expected sources in the first five suggestions.',
      },
      {
        label: 'nDCG at 5',
        value: '0.885',
        detail: 'Ranking quality on a scale from 0 to 1. Earlier matches contribute more.',
      },
    ],
    method:
      'The first stage used BM25 with a keyword boost and no embeddings or language model. The 81 queries spanned 19 clusters. The evaluator excluded 19 hidden source references, leaving 15 queries with no visible expected source. Those queries were skipped.',
    caveat:
      'These scores describe source selection on a hand-written test set. They do not measure the accuracy of answers.',
    command: 'npm run eval:routing',
    setup: 'With embeddings and router providers disabled, run from the repository root.',
    files: [
      ['Method and results by cluster', 'docs/routing-eval.md'],
      ['Raw query set', 'eval/routing-golden.yaml'],
    ],
  },
  'reliquary-tc': {
    name: 'Reliquary-TC',
    title: 'Note',
    accent: 'retrieval',
    date: '2026-09-30',
    revision: '7369c2c812eb9981f89456ddd376a893860fb1ca',
    summary: 'How many relevant notes appeared among the first ten results in a synthetic vault?',
    measure: 'Recall at 10',
    score: 0.96,
    interpretation:
      'The recorded baseline recovered 96% of relevant results in the first ten matches.',
    metrics: [
      {
        label: 'nDCG at 10',
        value: '0.841',
        detail: 'Ranking quality on a scale from 0 to 1. Earlier matches contribute more.',
      },
      {
        label: 'Indexing rate',
        value: '822.6',
        detail: 'Notes indexed per second on the reference host.',
      },
    ],
    method:
      'The small scenario indexed 100 synthetic notes in 200 chunks. The harness recorded five isolated samples on Linux x64 with four CPUs and took the median for each metric.',
    caveat:
      'This baseline describes a small, seeded vault. Indexing speed depends on hardware and workload. The linked record contains aggregate metrics and calibration data.',
    command: 'bun run perf:isolated',
    setup:
      'Check out commit 97b937482863, the measuredAtSha in Run metadata. Install dependencies, then run this command from packages/server.',
    files: [
      ['Method and setup', 'packages/server/eval/perf/README.md'],
      ['Baseline JSON', 'packages/server/eval/perf/baseline.small.json'],
      ['Run metadata', 'packages/server/eval/perf/baseline.small.provenance.json'],
    ],
  },
} as const;

export type ReportSlug = keyof typeof benchmarks;

// Only the two retrieval scores share a harness, corpus, cutoff and scale.
// Pin the pair so updating the current report requires a fresh comparison review.
const earlierRun =
  'https://github.com/The-40-Thieves/reliquary-tc/blob/4e97743970f16a311817e0b0d3de83e9295aa81c/packages/server/eval/perf/baseline.small';
const earlierScores = new Map([
  ['Recall at 10', '96%'],
  ['nDCG at 10', '0.841'],
]);

export function previousScore(revision: string, label: string) {
  if (revision !== '7369c2c812eb9981f89456ddd376a893860fb1ca') return;
  const value = earlierScores.get(label);
  if (value) return { value, href: earlierRun + '.json', time: '16:42 UTC' };
}

export function reports(entries: ProjectEntry[]) {
  return entries.flatMap((entry) => {
    const path = benchmarkPath(entry);
    if (!path) return [];
    const slug = entry.slug as ReportSlug;
    return [{ slug, path, report: benchmarks[slug] }];
  });
}

export function evidence(slug: ReportSlug) {
  const report = benchmarks[slug];
  const links: { name: string; href: string }[] = report.files.map(([name, path]) => ({
    name,
    href: 'https://github.com/The-40-Thieves/' + slug + '/blob/' + report.revision + '/' + path,
  }));
  if (previousScore(report.revision, report.measure)) {
    links.push(
      { name: 'Earlier scores', href: earlierRun + '.json' },
      { name: 'Earlier run metadata', href: earlierRun + '.provenance.json' },
    );
  }
  return links;
}

export function reportText(slug: ReportSlug, site: string) {
  const item = benchmarks[slug];
  const project = site + '/' + slug + '/';
  return [
    '# ' + item.name + ' benchmarks',
    '',
    'HTML version: ' + project + 'benchmarks/',
    '',
    item.summary,
    '',
    item.measure + ' · ' + String(item.score * 100) + '%',
    item.interpretation,
    '',
    ...item.metrics.map((m) => '- ' + m.label + ' · ' + m.value + ' — ' + m.detail),
    ...[item.measure, ...item.metrics.map((m) => m.label)].flatMap((label) => {
      const prior = previousScore(item.revision, label);
      return prior ? ['- Earlier run (' + prior.time + ') · ' + label + ' · ' + prior.value] : [];
    }),
    '',
    '## Method',
    '',
    item.date,
    '',
    item.method,
    '',
    item.caveat,
    '',
    item.setup,
    '',
    '```sh',
    item.command,
    '```',
    '',
    ...evidence(slug).map((f) => '- [' + f.name + '](' + f.href + ')'),
    '',
    '[Back to ' + item.name + '](' + project + ')',
    '',
  ].join('\n');
}
