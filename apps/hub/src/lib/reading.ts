/** Short first tasks shared by project HTML and its Markdown twin. Keep counts
 * and commands that change with releases in the project's own published data. */
export const reading: Partial<Record<string, { title: string; task: string }>> = {
  'aetheris-rs': {
    title: 'Check disk activity during a model run',
    task: 'In Aetheris Telemetry, note the SSD bytes written before loading a local model and again after a session. Compare the same drive both times. SMART readings depend on drive support and access to smartctl.',
  },
  'agent-graph': {
    title: 'Trace a file across sessions',
    task: 'Run agent-graph discover to check the session folders before indexing. Find a file by its lowercase name, then use the operation column to distinguish a read from an edit.',
  },
  'alexandria-mcp': {
    title: 'Check a citation',
    task: 'Ask for “Attention Is All You Need” and a citation. Compare the authors and abstract with arXiv 1706.03762. The source directory shows which providers need a key or additional configuration.',
  },
  'audio-forge': {
    title: 'Check a mix before delivery',
    task: 'Build ForgeAudio from source and run the delivery example on a copy of a WAV file. Pick a platform target and read the loudness and true peak checks. An exit code of 2 means the master did not meet the delivery checks.',
  },
  caravanserai: {
    title: 'Choose a board host',
    task: 'Try a handoff on the sample board first. For a real workspace, review the standalone access policy before starting the daemon. The development workspace below is for building and testing the project.',
  },
  codecalc: {
    title: 'Verify an execution result',
    task: 'Use list_languages to check for python3, then run print(6 * 7) with execute_code. Expect 42 and exit code 0. Review the unenforced limits in the result before running unfamiliar code. A successful calculation alone says nothing about sandbox strength.',
  },
  'deepmind-math-ds': {
    title: 'Choose a solver',
    task: 'For a Lean proof, point LEAN_BIN at the local Lean executable and use verify_lean4. Geometry uses a separate AlphaGeometry checkout. The research links credit the upstream work. Check the tool table for what this server actually runs.',
  },
  github: {
    title: 'Find the right place to report a problem',
    task: 'For a bug, open the affected repository and include reproduction steps, the version and the result you expected. For a vulnerability, use the private contact in the security policy. Each project can add its own contribution rules.',
  },
  'homebrew-tap': {
    title: 'Check the installed version',
    task: 'Choose alexandria-mcp for research or reliquary-tc for a notes vault. After installing one formula, run brew list --versions with its name. Use brew update to refresh the tap and brew upgrade with the same name to upgrade it.',
  },
  'own-the-house': {
    title: 'Prepare the host',
    task: 'Start with an Ubuntu 24.04 ARM host, SSH access and a Tailscale account. Read the provisioning guide first and finish each verification step before configuring the gateway. Keep credentials on the host.',
  },
  'reliquary-tc': {
    title: 'Start with a test vault',
    task: 'Connect a small vault and confirm you can find a known note before granting write access. If your client still uses the obsidian-tc name, check the migration instructions before changing its configuration.',
  },
  'suavecitos-soundboost-ai-toolkit': {
    title: 'Audit a mix locally',
    task: 'This unofficial toolkit needs Python 3.12 or later. Start with soundboost audit my_mix.wav using your own file. The local audit works without an account. Sign in only for operations that use the SoundBoost service.',
  },
  'the40thieves-dev': {
    title: 'Trace a published change',
    task: 'Follow a project from its GitHub metadata to the public manifest, then compare the Markdown page and site search. The publishing guide explains when the site rebuilds and how the read-only MCP and WebMCP tools get their data.',
  },
};
