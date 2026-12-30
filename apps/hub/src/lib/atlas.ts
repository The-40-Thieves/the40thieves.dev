import type { ProjectEntry } from '@the40thieves/schemas';

// Heights follow the silhouette of the engraving, sampled across the current catalog.
const ridge = [83, 87, 89, 85, 83, 79, 72, 68, 78, 82, 77, 69, 62];
export function commitAtlas(projects: Pick<ProjectEntry, 'slug' | 'head'>[]) {
  const points = projects.map(({ slug, head }, i) => {
    const t = projects.length === 1 ? 0.5 : i / (projects.length - 1);
    const pos = t * (ridge.length - 1);
    const left = Math.floor(pos);
    const base =
      ridge[left] + (pos - left) * (ridge[Math.min(left + 1, ridge.length - 1)] - ridge[left]);
    const offset = 4 * (parseInt(head.sha.slice(0, 7), 16) / 0xfffffff - 0.5);
    return {
      slug,
      number: String(i + 1).padStart(2, '0'),
      x: Number((((i + 0.5) * 100) / projects.length).toFixed(3)),
      y: Number((base + offset).toFixed(3)),
    };
  });
  const approaches: string[] = [];
  if (!points.length) return { points, path: '', approaches };
  let path = 'M0 ' + String(points[0].y - 3);
  let previous = { x: 0, y: points[0].y - 3 };
  for (const point of [...points, { x: 100, y: points[points.length - 1].y - 2 }]) {
    const mid = (previous.x + point.x) / 2;
    const curve = ' C' + [mid, previous.y, mid, point.y, point.x, point.y].join(' ');
    if (approaches.length < points.length)
      approaches.push('M' + String(previous.x) + ' ' + String(previous.y) + curve);
    path += curve;
    previous = point;
  }
  return { points, path, approaches };
}

// A small contour for each revision, with the outer slopes tapering to the baseline.
export function revisionHeights(sha: string) {
  return [
    0,
    ...Array.from(
      sha.slice(0, 7),
      (digit, i) =>
        Math.round((100 + parseInt(digit, 16) * 15) * Math.sin(((i + 1) * Math.PI) / 8)) / 10,
    ),
    0,
  ];
}

export function revisionRidge(sha: string) {
  const heights = revisionHeights(sha);
  return heights.slice(1).reduce((line, height, i) => {
    const mid = String(8 + i * 16);
    return line + ' C' + [mid, -heights[i], mid, -height, (i + 1) * 16, -height].join(' ');
  }, 'M0 0');
}

export const notes: Partial<Record<string, { task: string; note: string; guide?: string }>> = {
  'aetheris-rs': {
    task: 'Compare SSD writes during a local model run.',
    note: 'Record one drive’s bytes written before and after the same workload. Compare the difference. SMART availability depends on the drive and permissions.',
    guide: 'ssd-writes',
  },
  'agent-graph': {
    task: 'Trace a file across coding sessions.',
    note: 'Start with one file and follow the reads and edits across sessions. The graph only sees sessions you’ve indexed.',
    guide: 'file-history',
  },
  'alexandria-mcp': {
    task: 'Check a research citation against its source.',
    note: 'Search for “Attention Is All You Need” and follow the citation. Compare the title and author list against arXiv 1706.03762.',
    guide: 'sources',
  },
  'audio-forge': {
    task: 'Check a master against delivery specs.',
    note: 'Pick a delivery target and measure a mix. Compare the loudness and true peak readings against that target before exporting.',
    guide: 'architecture_and_engineering_guide',
  },
  caravanserai: {
    task: 'Hand off a task between coding agents.',
    note: 'Choose a board host. Follow one task from a claim to a completed handoff before adding another agent.',
    guide: 'standalone',
  },
  codecalc: {
    task: 'Run a calculation and check the result.',
    note: 'Try a calculation with a known answer. Compare the result and the execution status with the contract.',
    guide: 'contract',
  },
  'deepmind-math-ds': {
    task: 'Order the tasks in a dependency graph.',
    note: 'Define a draft, a review and a publication step. Make each step depend on the previous one and inspect the order the solver returns.',
    guide: 'first-graph',
  },
  github: {
    task: 'Find the contribution and security policies.',
    note: 'Check a repository’s own policy first. Use the organization’s guidance where a project has no specific instructions.',
  },
  'scoop-bucket': {
    task: 'Install Agent Graph on Windows x64.',
    note: 'Add the bucket once. The agent-graph manifest installs both the command line tool and the MCP server.',
  },
  'homebrew-tap': {
    task: 'Install Alexandria MCP or Reliquary-TC.',
    note: 'Choose the formula for the tool you need. Check the installed version before running an upgrade.',
  },
  morgiana: {
    task: 'Explore the TypeScript source on GitHub.',
    note: 'Start in the src directory. The package manifest lists the dependencies and scripts.',
  },
  'own-the-house': {
    task: 'Prepare a host for a self-managed AI setup.',
    note: 'Check the provisioning requirements before configuring the gateway. Keep credentials on the host.',
    guide: '00-provision-oci',
  },
  'reliquary-tc': {
    task: 'Recall a decision from an Obsidian vault.',
    note: 'Start with a small test vault. Find a note you already know before enabling any write access.',
    guide: 'getting-started/install',
  },
  specter: {
    task: 'Set up a local workspace for specification-driven development.',
    note: 'Check the prerequisites for the database, Rust API and web control plane in the Quick Start.',
  },
  'suavecitos-soundboost-ai-toolkit': {
    task: 'Audit a mix offline before opening REAPER.',
    note: 'Use a local audio file to run the first audit. Review the report before deciding whether to connect a SoundBoost account.',
    guide: 'first-audit',
  },
  'the40thieves-dev': {
    task: 'Follow a change from GitHub to this site.',
    note: 'Compare a project’s entry in the public manifest with its page and the search results. The publishing guide explains how the site rebuilds.',
  },
};
