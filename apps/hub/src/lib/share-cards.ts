import type { CloudinaryImage } from '@the40thieves/schemas';

// Static pages and projects without editorial media still get a page-specific preview.
const cards = new Map<string, Pick<CloudinaryImage, 'public_id' | 'version' | 'alt'>>([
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

export function shareCard(pathname: string) {
  return cards.get(pathname);
}
