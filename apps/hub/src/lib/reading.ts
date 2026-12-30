import type { ProjectEntry } from '@the40thieves/schemas';

const morgianaSource = {
  label: 'Browse the source',
  href: 'https://github.com/The-40-Thieves/morgiana/tree/main/src',
};

/** Directory fallback when a repository has no published guide. */
export function repositoryReading(project: Pick<ProjectEntry, 'slug' | 'readme' | 'url'>) {
  if (project.slug === 'morgiana') return { ...morgianaSource, kind: 'Source' };
  return project.readme
    ? { kind: 'README', label: 'Read the README', href: project.url + '#readme' }
    : { kind: 'Source', label: 'Browse the source', href: project.url };
}

/** Short first tasks shared by project HTML and its Markdown twin. Keep counts
 * and commands that change with releases in the project's own published data. */
export const reading: Partial<
  Record<
    string,
    { subject: string; title: string; task: string; next?: { label: string; href: string } }
  >
> = {
  'aetheris-rs': {
    subject: 'Hardware health and local AI monitoring',
    title: 'Check disk activity during a model run',
    task: 'In Aetheris Telemetry, note the SSD bytes written before loading a local model and again after a session. Compare the same drive both times. SMART readings depend on drive support and access to smartctl.',
  },
  'agent-graph': {
    subject: 'File history across coding agents',
    title: 'Trace a file across sessions',
    next: {
      label: 'Refresh the graph after another session',
      href: 'https://github.com/The-40-Thieves/agent-graph/wiki',
    },
    task: 'Run agent-graph discover to check the session folders before indexing. After extraction, search path_key for %/readme.md and check the op column for reads and edits. Only indexed sessions appear.',
  },
  'alexandria-mcp': {
    subject: 'Search and cite research sources',
    title: 'Check a citation',
    next: { label: 'Check source access requirements', href: '/alexandria/sources/' },
    task: 'Ask who wrote “Attention Is All You Need” and request a citation. Check that the answer credits Vaswani and coauthors and links to arXiv 1706.03762. Some sources require a key or extra configuration. Check the source directory before choosing a provider.',
  },
  'audio-forge': {
    subject: 'Mastering and loudness checks',
    title: 'Check a mix before delivery',
    task: 'Build ForgeAudio from source and run the delivery example on a copy of a WAV file. In the Apple Music example, the master measures −16.00 LUFS and peaks at −11.95 dBTP. Your result will depend on the mix. An exit code of 2 means the master did not meet the delivery checks.',
  },
  caravanserai: {
    subject: 'Kanban and messaging for coding agents',
    title: 'Choose a board host',
    task: 'Try a handoff on the sample board first. For a real workspace, review the standalone access policy before starting the daemon. The development workspace below is for building and testing the project.',
  },
  codecalc: {
    subject: 'Sandboxed code execution for AI agents',
    title: 'Verify an execution result',
    task: 'Use list_languages to check for python3, then run print(6 * 7) with execute_code. Expect 42 and exit code 0. Review the unenforced limits in the result before running unfamiliar code. A successful calculation alone says nothing about sandbox strength.',
  },
  'deepmind-math-ds': {
    subject: 'MCP solvers and proof checking',
    title: 'Choose a solver',
    task: 'This independent project draws on Google DeepMind research. For a Lean proof, point LEAN_BIN at the local Lean executable and use verify_lean4. Geometry uses a separate AlphaGeometry checkout. The research links credit the upstream work. Check the tool table for what this server actually runs.',
  },
  github: {
    subject: 'Contributing and security policies',
    title: 'Find the right place to report a problem',
    next: {
      label: 'Read the security policy',
      href: 'https://github.com/The-40-Thieves/.github/blob/main/SECURITY.md',
    },
    task: 'For a bug, open the affected repository and include reproduction steps, the version and the result you expected. For a vulnerability, use the private contact in the security policy. Each project can add its own contribution rules.',
  },
  'scoop-bucket': {
    subject: 'Install Agent Graph on Windows x64',
    title: 'Check both commands in PowerShell',
    task: 'After installing with Scoop, run Get-Command agent-graph, agent-graph-mcp in a new PowerShell window. Both names should resolve. Run scoop update agent-graph to update the CLI and the MCP server together.',
  },
  'homebrew-tap': {
    subject: 'Install Alexandria MCP and Reliquary-TC',
    title: 'Check the installed version',
    task: 'Choose alexandria-mcp for research or reliquary-tc for a notes vault. After installing one formula, run brew list --versions alexandria-mcp or brew list --versions reliquary-tc. Use brew update to refresh the tap and brew upgrade with the same name to upgrade it.',
  },
  morgiana: {
    subject: 'TypeScript source and project history',
    title: 'Explore the source tree',
    task: 'Open the src directory on GitHub to see how the code is organized. Check package.json for the project scripts and dependencies, then use the commit history to follow a change.',
    next: morgianaSource,
  },
  'own-the-house': {
    subject: 'Self-hosted AI on one server',
    title: 'Prepare the host',
    task: 'Start with an Ubuntu 24.04 ARM host, SSH access and a Tailscale account. Read the provisioning guide first and finish each verification step before configuring the gateway. Keep credentials on the host.',
  },
  'reliquary-tc': {
    subject: 'Obsidian memory for coding agents',
    title: 'Start with a test vault',
    task: 'Connect a small vault and confirm you can find a known note before granting write access. If your client still uses the obsidian-tc name, check the migration instructions before changing its configuration.',
  },
  specter: {
    subject: 'Specification-driven development with coding agents',
    title: 'Map the local services',
    task: 'Open the Quick Start and identify the three services you need locally. PostgreSQL stores the workspace, the Rust API serves it, and the Next.js control plane gives you a browser interface. Check that Docker, Cargo and npm are available before starting.',
  },
  'suavecitos-soundboost-ai-toolkit': {
    subject: 'Unofficial CLI and REAPER integration',
    title: 'Audit a mix locally',
    task: 'This unofficial toolkit needs Python 3.12 or later. Start with soundboost audit my_mix.wav using your own file. The local audit works without an account. Sign in only for operations that use the SoundBoost service.',
  },
  'the40thieves-dev': {
    subject: 'Source code for the project directory',
    title: 'Trace a published change',
    next: { label: 'Inspect the public manifest', href: '/manifest.json' },
    task: 'Follow a project from its GitHub metadata to the public manifest, then compare the Markdown page and site search. The publishing guide explains when the site rebuilds and how the read-only MCP and WebMCP tools get their data.',
  },
};
