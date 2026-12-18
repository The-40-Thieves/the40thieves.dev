import { afterEach, expect, test, vi } from 'vitest';
import { askGuide, discoveryClient, readSelection, readyModel } from '../src/lib/guide.ts';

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

test('leaves named, ambiguous and qualified requests for the model', () => {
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
