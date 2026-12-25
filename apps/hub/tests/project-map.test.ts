import { test, expect } from 'vitest';
import {
  projectInstallation,
  projectMap,
  packageSteps,
  buildInputs,
} from '../src/lib/project-map.ts';
test('build inputs only include projects still in the catalog and never create installation routes', () => {
  const entries = [
    project('the40thieves-dev'),
    project('reliquary-tc'),
    project('audio-forge'),
    project('other'),
  ];
  expect(buildInputs(entries).map((x) => x.slug)).toEqual(['reliquary-tc', 'audio-forge']);
  entries[1].listed = false;
  expect(buildInputs(entries).map((x) => x.slug)).toEqual(['audio-forge']);
  expect(buildInputs(entries.slice(1))).toEqual([]);
  expect(projectMap(entries, []).routes).toEqual([]);
});

const project = (slug: string, shell = '') => ({
  slug,
  name: slug,
  listed: true,
  hub: shell
    ? {
        tagline: slug,
        listed: true,
        docs_site: false,
        claim: { text: slug, source: 'https://example.com/', measured_on: '2026-12-23' },
        install: { shell },
      }
    : null,
});

test('the next catalog build changes routes, destinations and counts without a separate map file', () => {
  const a = project('agent-graph');
  const b = project('codecalc');
  const commands = 'brew install the-40-thieves/tap/';
  const source = project('homebrew-tap', commands + a.slug);
  const map = projectMap([a, b, source], [{ id: 'agent-graph', tools: [{ name: 'search' }] }]);
  expect(map.routes[0].projects.map((p) => [p.slug, p.tools])).toEqual([['agent-graph', 1]]);
  expect(map.other.map((n) => n.slug)).toEqual(['codecalc']);
  const next = projectMap(
    [a, b, project('homebrew-tap', commands + b.slug)],
    [{ id: 'codecalc', tools: [{ name: 'calc' }, { name: 'run' }] }],
  );
  expect(next.routes[0].projects.map((p) => [p.slug, p.tools])).toEqual([['codecalc', 2]]);
  expect(next.other.map((n) => n.slug)).toEqual(['agent-graph']);
  expect(next.maximum).toBe(2);
});

test('exclude hidden projects, unrelated commands and duplicate package references', () => {
  const command = 'scoop install the-40-thieves/agent-graph';
  const source = project(
    'scoop-bucket',
    [
      command,
      command,
      'scoop install third-party/codecalc',
      'scoop install the-40-thieves/private',
    ].join('\n'),
  );
  const map = projectMap(
    [source, project('agent-graph'), { ...project('private'), listed: false }, project('codecalc')],
    [],
  );
  expect(map.routes[0].projects.map((n) => n.slug)).toEqual(['agent-graph']);
  expect(map.other.map((n) => n.slug)).toEqual(['codecalc']);
  expect(projectMap([source], []).routes).toEqual([]);
  expect(projectMap([], []).maximum).toBe(1);
});

test('a distribution route alone enables Install without creating an empty install tab', () => {
  const target = project('agent-graph');
  const tap = project('homebrew-tap', 'brew install the-40-thieves/tap/agent-graph');
  const install = projectInstallation(target, [tap, target]);
  expect(install.hasInstall).toBe(true);
  expect(install.installs).toEqual([]);
  expect(install.distributors.map(({ source }) => source.slug)).toEqual(['homebrew-tap']);
  expect(projectInstallation(target, [target]).hasInstall).toBe(false);
  expect(projectInstallation(tap, [tap]).hasInstall).toBe(true);
});

test('package choices preserve the exact publisher commands in their original order', () => {
  const alex = project('alexandria-mcp');
  const vault = project('reliquary-tc');
  const brew = [
    'brew install the-40-thieves/tap/reliquary-tc',
    'brew install the-40-thieves/tap/alexandria-mcp',
  ];
  const tap = project('homebrew-tap', brew.join('\r\n'));
  const choices = packageSteps(tap, [alex, vault]);
  expect(choices.map((step) => step.command)).toEqual(brew);
  expect(choices.map((step) => step.title)).toEqual(['Reliquary-TC', 'Alexandria MCP']);
  expect(packageSteps(tap, [alex, { ...vault, listed: false }])).toEqual([]);
  expect(
    packageSteps(project('homebrew-tap', 'brew update\n' + brew.join('\n')), [alex, vault]),
  ).toEqual([]);
  expect(packageSteps(project('homebrew-tap', [brew[0], brew[0]].join('\n')), [vault])).toEqual([]);
});

test('Scoop setup must precede a known installation for steps to replace the full block', () => {
  const setup = 'scoop bucket add the-40-thieves https://github.com/The-40-Thieves/scoop-bucket';
  const install = 'scoop install the-40-thieves/agent-graph';
  const steps = (commands: string[]) =>
    packageSteps(project('scoop-bucket', commands.join('\n')), [project('agent-graph')]);
  expect(steps([setup, install]).map((step) => step.command)).toEqual([setup, install]);
  expect(steps([setup])).toEqual([]);
  expect(steps([install, setup])).toEqual([]);
  expect(steps([setup, 'scoop install elsewhere/agent-graph'])).toEqual([]);
});
