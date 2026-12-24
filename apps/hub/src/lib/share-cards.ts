import type { CloudinaryImage } from '@the40thieves/schemas';

// Static pages and projects without editorial media still get a page-specific preview.
const cards = new Map<string, Pick<CloudinaryImage, 'public_id' | 'version' | 'alt'>>([
  [
    '/aetheris-rs/',
    {
      public_id: 'the40thieves/aetheris-rs/share',
      version: 1797614622,
      alt: 'Aetheris from The 40 Thieves. Track disk health and hardware activity while running local AI models.',
    },
  ],
  [
    '/deepmind-math-ds/',
    {
      public_id: 'the40thieves/deepmind-math-ds/share',
      version: 1797614624,
      alt: 'DeepMind Math DS from The 40 Thieves. Check a Lean proof or solve a graph problem from an MCP client.',
    },
  ],
  [
    '/github/',
    {
      public_id: 'the40thieves/github/share',
      version: 1797614625,
      alt: 'Contributing from The 40 Thieves. Find the right place to report bugs, disclose vulnerabilities and propose changes.',
    },
  ],
  [
    '/homebrew-tap/',
    {
      public_id: 'the40thieves/homebrew-tap/share',
      version: 1797614627,
      alt: 'Homebrew Tap from The 40 Thieves. Install and update Alexandria MCP and Reliquary-TC with Homebrew.',
    },
  ],
  [
    '/own-the-house/',
    {
      public_id: 'the40thieves/own-the-house/share',
      version: 1797614628,
      alt: 'Own the House from The 40 Thieves. Run a model gateway, agent and memory on one server you control.',
    },
  ],
  [
    '/suavecitos-soundboost-ai-toolkit/',
    {
      public_id: 'the40thieves/suavecitos-soundboost-ai-toolkit/share',
      version: 1797614630,
      alt: 'Unofficial SoundBoost.ai toolkit from The 40 Thieves. Audit a mix locally or master it from the terminal, an AI agent or REAPER.',
    },
  ],
  [
    '/the40thieves-dev/',
    {
      public_id: 'the40thieves/the40thieves-dev/share',
      version: 1797614632,
      alt: 'the40thieves.dev from The 40 Thieves. See how GitHub repositories become project pages, search results and MCP tools.',
    },
  ],
  [
    '/alexandria-mcp/',
    {
      public_id: 'the40thieves/alexandria-mcp/share',
      version: 1797161281,
      alt: 'Alexandria MCP from The 40 Thieves. Search public libraries and cite sources from your MCP client.',
    },
  ],
  [
    '/alexandria/sources/',
    {
      public_id: 'the40thieves/alexandria/sources/share',
      version: 1797161283,
      alt: 'Source catalog from The 40 Thieves. See which libraries you can search in the browser, through the relay, or via MCP.',
    },
  ],
  [
    '/alexandria/try/',
    {
      public_id: 'the40thieves/alexandria/try/share',
      version: 1797161285,
      alt: 'Try Alexandria from The 40 Thieves. Search across libraries and get answers with citations from your own model.',
    },
  ],
  [
    '/audio-forge/',
    {
      public_id: 'the40thieves/audio-forge/share',
      version: 1797161286,
      alt: 'Audio Forge from The 40 Thieves. Master a track for its destination and check the results before release.',
    },
  ],
  [
    '/codecalc/',
    {
      public_id: 'the40thieves/codecalc/share',
      version: 1797161288,
      alt: 'CodeCalc from The 40 Thieves. Calculate, run code, and check logic in a Rust sandbox.',
    },
  ],
  [
    '/changelog/',
    {
      public_id: 'the40thieves/changelog/share',
      version: 1797161290,
      alt: 'Changelog from The 40 Thieves. Follow updates to The 40 Thieves site and its tools.',
    },
  ],
  [
    '/design/library/',
    {
      public_id: 'the40thieves/design/library/share',
      version: 1797161292,
      alt: 'Design library from The 40 Thieves. Explore design and motion resources with licensing notes for commercial work.',
    },
  ],
]);

const summit = new Map([
  ['/', { file: 'home', alt: 'The 40 Thieves. Open-source tools for coding agents.' }],
  ['/projects/', { file: 'projects', alt: 'The 40 Thieves open-source project directory.' }],
  ['/tools/', { file: 'tools', alt: 'Tool Atlas and Stack Builder for MCP servers.' }],
  ['/scoop-bucket/', { file: 'scoop-bucket', alt: 'Scoop Bucket for Windows.' }],
  [
    '/reliquary-tc/benchmarks/',
    { file: 'reliquary-benchmarks', alt: 'Reliquary-TC note retrieval benchmark. Recall at 10.' },
  ],
  [
    '/alexandria-mcp/benchmarks/',
    {
      file: 'alexandria-benchmarks',
      alt: 'Alexandria MCP source routing benchmark. Recall at 20.',
    },
  ],
]);

export function summitCard(pathname: string, site: URL | undefined) {
  const card = summit.get(pathname);
  if (card) return { url: new URL('/og/summit/' + card.file + '.jpg', site).href, alt: card.alt };
}

export function shareCard(pathname: string) {
  return cards.get(pathname === '/codecalc/try/' ? '/codecalc/' : pathname);
}
