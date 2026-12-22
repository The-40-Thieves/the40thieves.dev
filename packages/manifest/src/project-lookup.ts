// Search vocabulary only. Always join against the caller's listed catalog.
const topics = new Map<string, string[]>([
  ['aetheris-rs', ['Hardware health', 'Local AI workloads', 'Aetheris']],
  ['agent-graph', ['File history', 'Trace changes', 'Who edited a file']],
  ['alexandria-mcp', ['Literature search', 'Cite sources', 'Public libraries']],
  ['audio-forge', ['Audio mastering', 'Delivery specs']],
  ['caravanserai', ['Task board', 'Kanban', 'Assign a task']],
  ['codecalc', ['Solve equations', 'Run code', 'Calculator']],
  ['deepmind-math-ds', ['Geometry', 'Optimization problems']],
  ['github', ['Contribution guides', 'Organization policies']],
  ['scoop-bucket', ['Scoop install', 'Windows packages', 'Agent Graph for Windows']],
  ['homebrew-tap', ['Brew install', 'Homebrew packages']],
  ['own-the-house', ['Self hosted AI']],
  ['reliquary-tc', ['Share notes', 'Vault', 'Obsidian', 'Agent memory', 'Recall a decision']],
  [
    'suavecitos-soundboost-ai-toolkit',
    ['Split tracks', 'Tag tracks', 'REAPER', 'Soundboost AI Toolkit'],
  ],
  ['the40thieves-dev', ['Website source', 'Site integration']],
]);

export function projectTasks(slug: string) {
  return [...(topics.get(slug) ?? [])];
}

function words(value: string) {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
}

// Match whole phrases, so a task like "vault" does not match "vaulting".
export function projectMatch(query: string, project: { slug: string; name: string }) {
  const sentence = ' ' + words(query) + ' ';
  const contains = (phrase: string) => {
    const term = words(phrase);
    return term !== '' && sentence.includes(' ' + term + ' ');
  };
  if (contains(project.slug) || contains(project.name)) return 2;
  return projectTasks(project.slug).some(contains) ? 1 : 0;
}
