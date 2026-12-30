// Keep copy for the profile and the website together. Repository slugs and URLs stay stable.
const identities = new Map<string, readonly [string, string]>([
  ['aetheris-rs', ['Aetheris', 'Track hardware health and local AI workloads.']],
  ['agent-graph', ['Agent Graph', 'Trace a file across coding sessions and agents.']],
  ['alexandria-mcp', ['Alexandria MCP', 'Search and cite sources from 152 public libraries.']],
  ['audio-forge', ['Audio Forge', 'Master a track and check it against delivery specs.']],
  ['caravanserai', ['Caravanserai', 'Coordinate coding agents on a shared task board.']],
  ['codecalc', ['Codecalc', 'Run code, check logic, and solve equations.']],
  [
    'deepmind-math-ds',
    ['DeepMind Math DS', 'Work through geometry, logic, and optimization problems.'],
  ],
  ['github', ['.github', 'Read the organization’s policies and contribution guides.']],
  ['scoop-bucket', ['Scoop Bucket', 'Install Agent Graph on Windows x64 with Scoop.']],
  ['specter', ['Specter', 'Build and review software from specifications with coding agents.']],
  ['homebrew-tap', ['Homebrew Tap', 'Install Alexandria MCP or Reliquary-TC with Homebrew.']],
  ['own-the-house', ['Own the House', 'Set up a self-hosted AI environment.']],
  ['morgiana', ['Morgiana', 'Browse the TypeScript source and project history on GitHub.']],
  ['reliquary-tc', ['Reliquary-TC', 'Connect coding agents to your Obsidian vault.']],
  [
    'suavecitos-soundboost-ai-toolkit',
    ['SoundBoost.ai Toolkit', 'Master, split, and tag tracks in a terminal or REAPER.'],
  ],
  [
    'the40thieves-dev',
    ['the40thieves.dev', 'Explore how this site pulls project data from GitHub.'],
  ],
]);
export function identity(slug: string, repo: string, summary: string) {
  const entry = identities.get(slug);
  return { name: entry?.[0] ?? repo, summary: entry?.[1] ?? summary };
}
