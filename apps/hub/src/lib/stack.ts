import * as z from 'zod/mini';

// The browser blocks dynamic code. Skip the JIT capability probe before constructing schemas.
if (typeof window !== 'undefined') z.config({ jitless: true });

export const clients = {
  'claude-code': { label: 'Claude Code', path: '.mcp.json' },
  cursor: { label: 'Cursor', path: '.cursor/mcp.json' },
  vscode: { label: 'VS Code', path: '.vscode/mcp.json' },
};
export type Client = keyof typeof clients;

// Reviewed launch templates only. No commands from query strings, guides or shared links.
export const servers = {
  'agent-graph': {
    name: 'Agent Graph',
    key: 'agent-graph',
    group: 'Development',
    summary: 'Trace file changes across coding sessions.',
    config: { command: 'agent-graph-mcp', args: [] },
    note: 'Install agent-graph-mcp from the project release and add it to PATH.',
  },
  'alexandria-mcp': {
    name: 'Alexandria MCP',
    key: 'alexandria',
    group: 'Research',
    summary: 'Search public libraries and read original sources.',
    config: { command: 'npx', args: ['-y', '@the-40-thieves/alexandria-mcp'] },
    note: 'Requires Node.js and npx. Library searches can contact external sources.',
  },
  'audio-forge': {
    name: 'Audio Forge',
    key: 'forge',
    group: 'Audio',
    summary: 'Master tracks and check delivery specs.',
    config: { command: '/path/to/forge-mcp', args: [], env: { FORGE_MCP_ROOT: '/path/to/music' } },
    note: 'Build forge-mcp from source. Replace both paths with your binary and music folder.',
  },
  caravanserai: {
    name: 'Caravanserai',
    key: 'caravanserai',
    group: 'Development',
    summary: 'Coordinate agents on a shared task board.',
    config: { url: 'https://example.invalid/boards/BOARD_ID/mcp' },
    note: 'Replace the example endpoint with your board URL. Configure host authentication separately.',
  },
  codecalc: {
    name: 'CodeCalc',
    key: 'codecalc',
    group: 'Computation',
    summary: 'Run code, compare results and solve equations.',
    config: { command: 'uvx', args: ['codecalc[full]'] },
    note: 'Install uv and run the CodeCalc setup. Review the local execution policy before running code.',
  },
  'deepmind-math-ds': {
    name: 'DeepMind Math DS',
    key: 'deepmind-math-ds',
    group: 'Computation',
    summary: 'Test algorithms, explore graphs and verify proofs.',
    config: {
      command: '/path/to/.venv/bin/python',
      args: ['/path/to/deepmind-math-ds/server.py'],
      env: { PYTHONIOENCODING: 'utf-8' },
    },
    note: 'Replace both paths with your Python interpreter and server.py. Some tools run code or use Google services.',
  },
  'reliquary-tc': {
    name: 'Reliquary-TC',
    key: 'reliquary-tc',
    group: 'Research',
    summary: 'Search and organize an Obsidian vault.',
    config: {
      command: 'npx',
      args: ['-y', 'reliquary-tc'],
      env: { RELIQUARY_TC_CONFIG: '/path/to/config.json' },
    },
    note: 'Replace the config path with the absolute path to your vault configuration.',
  },
  'the40thieves-dev': {
    name: 'The 40 Thieves',
    key: 'the40thieves',
    group: 'Development',
    summary: 'Look up projects, releases and setup guides.',
    config: { url: 'https://the40thieves.dev/mcp' },
    note: 'Read-only remote server. Queries go to the public website.',
  },
};

export type ServerId = keyof typeof servers;
export const ids = Object.keys(servers) as ServerId[];

export const directory = {
  ...servers,
  'suavecitos-soundboost-ai-toolkit': {
    name: 'SoundBoost.ai Toolkit',
    group: 'Audio',
    summary: 'Audit mixes and prepare releases with the unofficial toolkit.',
    note: 'Browse only. See the setup guide for account permissions and local audio access.',
  },
};
export type AtlasId = keyof typeof directory;
export function buildable(id: AtlasId): id is ServerId {
  return Object.hasOwn(servers, id);
}
export const localStackSchema = z.strictObject({
  client: z.enum(['claude-code', 'cursor', 'vscode']),
  servers: z.array(z.enum(ids)).check(
    z.maxLength(ids.length),
    z.refine((list) => new Set(list).size === list.length),
  ),
});
export const stackSchema = localStackSchema.check(z.refine((s) => s.servers.length > 0));
export const linkId = z.uuidv4();
export type Stack = z.infer<typeof stackSchema>;

export function needsSetup(id: ServerId) {
  return [
    'agent-graph',
    'codecalc',
    'audio-forge',
    'caravanserai',
    'deepmind-math-ds',
    'reliquary-tc',
  ].includes(id);
}

function entry(id: ServerId, client: Client) {
  const { config } = servers[id];
  if ('url' in config) return client === 'cursor' ? config : { type: 'http', ...config };
  return client === 'vscode' ? { type: 'stdio', ...config } : config;
}
export function configuration(stack: Stack) {
  const key = stack.client === 'vscode' ? 'servers' : 'mcpServers';
  return JSON.stringify(
    {
      [key]: Object.fromEntries(
        ids
          .filter((id) => stack.servers.includes(id))
          .map((id) => [servers[id].key, entry(id, stack.client)]),
      ),
    },
    null,
    2,
  );
}

export function installLink(id: ServerId, client: Client) {
  if (client === 'claude-code' || needsSetup(id)) return;
  const config = entry(id, client);
  const name = servers[id].key;
  return client === 'vscode'
    ? 'vscode:mcp/install?' + encodeURIComponent(JSON.stringify({ name, ...config }))
    : 'cursor://anysphere.cursor-deeplink/mcp/install?name=' +
        encodeURIComponent(name) +
        '&config=' +
        encodeURIComponent(btoa(JSON.stringify(config)));
}
