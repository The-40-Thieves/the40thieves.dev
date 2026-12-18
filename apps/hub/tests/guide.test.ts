import { afterEach, expect, test, vi } from 'vitest';
import { projectMatch, projectTasks } from '@the40thieves/manifest/project-lookup';
import {
  askGuide,
  catalogSelection,
  discoveryClient,
  prepareGuide,
  readSelection,
  readyModel,
} from '../src/lib/guide.ts';

const projects = ['agent-graph', 'caravanserai'].map((slug) => ({
  slug,
  name: slug,
  summary: slug,
  repo: 'https://github.com/The-40-Thieves/' + slug,
  install: { shell: 'published' },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  ['Which projects have VS Code setup?', 'vscode'],
  ['Which projects work with vscode setup instructions?', 'vscode'],
  ['Which projects are available for the vscode?', 'vscode'],
  ['Show me tools compatible with the Cursor installation instructions', 'cursor'],
  ['List all projects for vscode', 'vscode'],
  ['What tools work with Visual Studio Code?', 'vscode'],
  ['Which tools have Cursor setup?', 'cursor'],
  ['  SHOW  ME all the repos that support Cursor! ', 'cursor'],
  ['Find repositories with Claude Code configuration', 'claude-code'],
  ['Which tools can I use with claude-code?', 'claude-code'],
  ['Please list tools for shell', 'shell'],
])('answers %s directly without consulting the model', async (question, client) => {
  const availability = vi.fn();
  vi.stubGlobal('window', { LanguageModel: { availability } });
  const signal = new AbortController().signal;
  expect(await askGuide(question, projects, signal)).toEqual({ view: 'discover', client });
  expect(availability).not.toHaveBeenCalled();
});

test('strips trailing punctuation only, even outside the form length limit', () => {
  const punctuation = '?!'.repeat(10000);
  expect(discoveryClient('List tools for Cursor' + punctuation)).toBe('cursor');
  expect(discoveryClient('List tools for Cursor' + punctuation + ' and shell')).toBeNull();
});

test('never treats named, ambiguous or qualified requests as client lists', () => {
  for (const query of [
    'Show Reliquary-TC setup for Cursor',
    'Compare Agent Graph and Caravanserai for shell',
    'Which projects have VS Code and Cursor setup?',
    'Which projects are available for the VS Code setup with no dependencies?',
    'List all tools for Cursor with an MIT license',
    'Which projects do not support Cursor?',
    'List projects for unknown',
    'What is the weather in Cursor?',
  ])
    expect(discoveryClient(query)).toBeNull();
});

test('exact names skip the model while extra constraints and ambiguous aliases stay unresolved', async () => {
  const availability = vi.fn();
  vi.stubGlobal('window', { LanguageModel: { availability } });
  const signal = new AbortController().signal;
  const catalog = [{ ...projects[0], name: 'Agent Graph' }, projects[1]];
  expect(await askGuide('Compare Agent Graph and caravanserai?', catalog, signal)).toEqual({
    view: 'compare',
    left: catalog[0],
    right: catalog[1],
  });
  for (const q of ['Show agent-graph setup for VS Code', 'Set up Agent Graph for vscode!']) {
    expect(await askGuide(q, catalog, signal)).toEqual({
      view: 'setup',
      project: catalog[0],
      client: 'vscode',
    });
  }
  expect(availability).not.toHaveBeenCalled();
  for (const q of [
    'Compare agent-graph with Agent Graph',
    'Compare agent-graph and caravanserai for shell',
    'Show private setup for Cursor',
    'Set up Agent Graph for Cursor and shell',
    'Compare Agent Graph and caravanserai and something',
  ]) {
    expect(catalogSelection(q, catalog)).toBeNull();
  }
  expect(catalogSelection('Set up Agent Graph for Cursor', [...catalog, catalog[0]])).toBeNull();
});

test('task matches narrow local context while an open question retains the whole catalog', async () => {
  const prompt = vi
    .fn()
    .mockResolvedValue('{"view":"setup","slugs":["agent-graph"],"client":"shell"}');
  vi.stubGlobal('window', {
    LanguageModel: {
      availability: () => Promise.resolve('available'),
      create: () => Promise.resolve({ prompt, destroy: vi.fn() }),
    },
  });
  const ask = (question: string) => askGuide(question, projects, new AbortController().signal);
  await ask('I need a tool for file history');
  expect(prompt.mock.calls[0][0]).toContain('agent-graph');
  expect(prompt.mock.calls[0][0]).not.toContain('caravanserai');
  await ask('What is a good place to start?');
  expect(prompt.mock.calls[1][0]).toContain('caravanserai');
  expect(prompt.mock.calls[1][0]).toContain('agent-graph');
  expect(await ask('I want to compare file history and the task board')).toEqual({
    view: 'compare',
    left: projects[0],
    right: projects[1],
  });
  expect(await ask('Compare Kanban vs file history')).toEqual({
    view: 'compare',
    left: projects[1],
    right: projects[0],
  });
  expect(prompt).toHaveBeenCalledTimes(2);
  await ask('How does file history differ from the task board?');
  expect(prompt.mock.calls[2][0]).toContain('caravanserai');
  expect(prompt.mock.calls[2][0]).toContain('agent-graph');
  prompt.mockResolvedValue('{"view":"compare","slugs":["agent-graph","caravanserai"],"client":""}');
  expect(await ask('I need a tool for file history')).toBeNull();
  expect(prompt.mock.calls[3][1]).toHaveProperty('responseConstraint.properties.slugs.items.enum', [
    'agent-graph',
  ]);
  expect(await ask('Compare file history with a collaboration tool')).toHaveProperty(
    'view',
    'compare',
  );
  expect(prompt.mock.calls[4][0]).toContain('caravanserai');
});

test('project phrases preserve Unicode and cannot be mutated by callers', () => {
  const cafe = { slug: 'test', name: 'Café' };
  expect(projectMatch('Cafe\u0301', cafe)).toBe(2);
  expect(projectMatch('vaulting', { slug: 'reliquary-tc', name: 'Reliquary-TC' })).toBe(0);
  projectTasks('agent-graph').pop();
  expect(projectTasks('agent-graph')).toContain('Who edited a file');
});

test('catalog and model answers release preparation once across distinct abort signals', async () => {
  const prompt = vi.fn().mockResolvedValue('{"view":"discover","slugs":[],"client":"shell"}');
  const destroy = vi.fn();
  const availability = vi.fn().mockResolvedValue('available');
  vi.stubGlobal('window', {
    LanguageModel: { availability, create: () => Promise.resolve({ prompt, destroy }) },
  });
  for (const question of ['Show agent-graph setup for Cursor', 'I need a client']) {
    const controller = new AbortController();
    const ready = await prepareGuide(projects, controller.signal);
    await askGuide(question, projects, new AbortController().signal, Promise.resolve(ready));
    expect(destroy).toHaveBeenCalledOnce();
    controller.abort();
    expect(destroy).toHaveBeenCalledOnce();
    destroy.mockClear();
  }
  expect(prompt).toHaveBeenCalledOnce();
  await askGuide('help', projects, new AbortController().signal, Promise.resolve(null));
  expect(availability).toHaveBeenCalledTimes(2);
});

test('submission adopts a pending session without prompting early or sharing question history', async () => {
  const prompt = vi.fn().mockResolvedValue('{"view":"discover","slugs":[],"client":"shell"}');
  const destroy = vi.fn();
  const create = vi.fn().mockResolvedValue({ prompt, destroy });
  vi.stubGlobal('window', {
    LanguageModel: { availability: () => Promise.resolve('available'), create },
  });
  const controller = new AbortController();
  const warm = prepareGuide(projects, controller.signal);
  expect(prompt).not.toHaveBeenCalled();
  await askGuide('first', projects, controller.signal, warm);
  expect(create).toHaveBeenCalledOnce();
  expect(prompt).toHaveBeenCalledOnce();
  controller.abort();
  expect(destroy).toHaveBeenCalledOnce();
  await askGuide('another', projects, new AbortController().signal);
  expect(create).toHaveBeenCalledTimes(2);
  expect(destroy).toHaveBeenCalledTimes(2);
});

test('a late session is released even if the browser ignores cancellation during creation', async () => {
  const controller = new AbortController();
  const destroy = vi.fn();
  const prompt = vi.fn();
  vi.stubGlobal('window', {
    LanguageModel: {
      availability: () => Promise.resolve('available'),
      create: () => {
        controller.abort();
        return Promise.resolve({ prompt, destroy });
      },
    },
  });
  await expect(prepareGuide(projects, controller.signal)).resolves.toBeNull();
  expect(destroy).toHaveBeenCalledOnce();
  expect(prompt).not.toHaveBeenCalled();
});

test('only listed distinct projects and known clients can select a view', () => {
  const compare = { view: 'compare', slugs: projects.map((p) => p.slug), client: '' };
  expect(readSelection(compare, projects)).toEqual({
    view: 'compare',
    left: projects[0],
    right: projects[1],
  });
  const setup = { view: 'setup', slugs: ['agent-graph'], client: 'cursor' };
  expect(readSelection(setup, projects)).toEqual({
    view: 'setup',
    project: projects[0],
    client: 'cursor',
  });
  expect(readSelection({ view: 'discover', slugs: [], client: 'vscode' }, projects)).toEqual({
    view: 'discover',
    client: 'vscode',
  });
  for (const bad of [
    null,
    [],
    {},
    { ...compare, slugs: ['agent-graph', 'agent-graph'] },
    { ...compare, client: 'shell' },
    { ...setup, slugs: ['private'] },
    { ...setup, client: 'constructor' },
    { ...setup, command: 'untrusted' },
    { ...setup, html: 'untrusted' },
  ]) {
    expect(readSelection(bad, projects)).toBeNull();
  }
});

test('blank clients use the shell default without accepting omitted or unknown clients', () => {
  const setup = { view: 'setup', slugs: ['agent-graph'] };
  expect(readSelection({ ...setup, client: '' }, projects)).toEqual({
    view: 'setup',
    project: projects[0],
    client: 'shell',
  });
  expect(readSelection({ view: 'discover', slugs: [], client: '' }, projects)).toEqual({
    view: 'discover',
    client: 'shell',
  });
  expect(readSelection(setup, projects)).toBeNull();
  expect(readSelection({ ...setup, client: 'invalid' }, projects)).toBeNull();
});

test('a rejected readiness check leaves manual controls available without throwing', async () => {
  vi.stubGlobal('window', {
    LanguageModel: { availability: () => Promise.reject(new Error('blocked by policy')) },
  });
  expect(await readyModel()).toBeNull();
});

test('an unavailable model never initiates a model download', async () => {
  const create = vi.fn();
  vi.stubGlobal('window', {
    LanguageModel: { availability: () => Promise.resolve('downloadable'), create },
  });
  expect(await readyModel()).toBeNull();
  expect(await askGuide('question', projects, new AbortController().signal)).toBeNull();
  expect(create).not.toHaveBeenCalled();
});

test('a malformed response releases the session without sending setup text to the model', async () => {
  const destroy = vi.fn();
  const prompt = vi.fn().mockResolvedValue('invalid');
  vi.stubGlobal('window', {
    LanguageModel: {
      availability: () => Promise.resolve('available'),
      create: () => Promise.resolve({ prompt, destroy }),
    },
  });
  await expect(askGuide('question', projects, new AbortController().signal)).rejects.toThrow();
  expect(prompt.mock.calls[0][0]).not.toContain('published');
  expect(destroy).toHaveBeenCalledOnce();
});
