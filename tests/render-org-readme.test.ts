import type { Manifest } from '@the40thieves/schemas';
import { expect, test } from 'vitest';

import {
  bodyOf,
  readmeChanged,
  renderOrgReadme,
  type CardHashes,
} from '../scripts/render-org-readme.ts';

const source = { repo: 'The-40-Thieves/the40thieves.dev', path: 'x', sha: 'c'.repeat(40) };

const manifest: Manifest = {
  version: 1,
  generated_at: '2026-11-04T09:27:36.201Z',
  commit: '46fb607981efe5f0114f429c1820f81900b179d0',
  site: 'https://the40thieves.dev',
  projects: [
    {
      slug: 'codecalc',
      name: 'codecalc',
      tagline: 'A calculator for agents: 51 tools | sandboxed.',
      description: null,
      listed: true,
      repo: 'https://github.com/The-40-Thieves/codecalc',
      page: '/codecalc/',
      release: {
        tag: 'v0.13.0',
        published_at: '2026-09-21T23:44:00Z',
        url: 'https://github.com/The-40-Thieves/codecalc/releases/tag/v0.13.0',
        notes: null,
        notes_truncated: false,
      },
      install: {
        shell: "uvx 'codecalc[full]' setup --write",
        'claude-code': null,
        cursor: null,
        vscode: null,
      },
      docs: 'https://the40thieves.dev/codecalc/docs/',
      source,
    },
    {
      slug: 'audio-forge',
      name: 'audio-forge',
      tagline: 'An audio delivery pipeline AI agents can drive.',
      description: null,
      listed: true,
      repo: 'https://github.com/The-40-Thieves/audio-forge',
      page: '/audio-forge/',
      release: null,
      install: { shell: null, 'claude-code': null, cursor: null, vscode: null },
      docs: null,
      source,
    },
    {
      slug: 'own-the-house',
      name: 'own-the-house',
      tagline: 'own-the-house',
      description: null,
      listed: false,
      repo: 'https://github.com/The-40-Thieves/own-the-house',
      page: null,
      release: null,
      install: { shell: null, 'claude-code': null, cursor: null, vscode: null },
      docs: null,
      source,
    },
  ],
  pages: ['/', '/404/', '/audio-forge/', '/codecalc/'],
  tools: [],
  changelog: [],
  mcp: { endpoint: 'https://the40thieves.dev/mcp', tools: [] },
};

const hashes: CardHashes = {
  banner: 'aaaa1111',
  cards: { codecalc: 'bbbb2222', 'audio-forge': 'cccc3333' },
};

test('one alphabetical project directory, direct source links and recent releases', () => {
  const md = renderOrgReadme(manifest, hashes, '2026-11-04T10:00:00.000Z');
  expect(md).toContain(
    '[![The 40 Thieves](https://the40thieves.dev/og/banner.svg?v=aaaa1111)](https://the40thieves.dev)',
  );
  expect(md).not.toContain('/og/card/');
  expect(md).toContain('[audio-forge](https://the40thieves.dev/audio-forge/)');
  expect(md.indexOf('[audio-forge]')).toBeLessThan(md.indexOf('[codecalc]'));
  expect(md).toContain('[Source](https://github.com/The-40-Thieves/codecalc)');
  expect(md).toContain(
    '[codecalc v0.13.0](https://github.com/The-40-Thieves/codecalc/releases/tag/v0.13.0)',
  );
  expect(md).toContain('51 tools \\| sandboxed.');
  expect(md).not.toContain('own-the-house');
  expect(md).toContain(
    '| [audio-forge](https://the40thieves.dev/audio-forge/) | An audio delivery pipeline AI agents can drive. | [Source](https://github.com/The-40-Thieves/audio-forge) |',
  );
  expect(md).toContain(
    '| [codecalc](https://the40thieves.dev/codecalc/) | A calculator for agents: 51 tools \\| sandboxed. | [Source](https://github.com/The-40-Thieves/codecalc) |',
  );
  expect(md).toContain('/projects/');
  expect(md).toContain('/releases.xml');
  expect(md).toContain('[Security](../SECURITY.md)');
  expect(md.endsWith('\n')).toBe(true);
});

test('the trailer names the hub commit and the time, and bodyOf strips it', () => {
  const md = renderOrgReadme(manifest, hashes, '2026-11-04T10:00:00.000Z');
  expect(md).toContain('Last updated 2026-11-04 from the40thieves.dev at commit 46fb607.');
  expect(bodyOf(md)).not.toContain('Last updated');
  expect(bodyOf(md)).toBe(bodyOf(renderOrgReadme(manifest, hashes, '2026-12-25T00:00:00.000Z')));
});

test('readmeChanged ignores the trailer and CRLF, so an unchanged manifest commits nothing', () => {
  const a = renderOrgReadme(manifest, hashes, '2026-11-04T10:00:00.000Z');
  const b = renderOrgReadme(manifest, hashes, '2026-11-05T10:00:00.000Z');
  expect(readmeChanged(a, b)).toBe(false);
  expect(readmeChanged(a, b.replaceAll('\n', '\r\n'))).toBe(false);
  expect(readmeChanged(a, null)).toBe(true);
  const moved = renderOrgReadme(
    manifest,
    { ...hashes, banner: 'ffff0000' },
    '2026-11-04T10:00:00.000Z',
  );
  expect(readmeChanged(a, moved)).toBe(true);
});

test('a hash is required for every listed project card', () => {
  expect(() =>
    renderOrgReadme(
      manifest,
      { banner: 'aaaa1111', cards: { codecalc: 'bbbb2222' } },
      '2026-11-04T10:00:00.000Z',
    ),
  ).toThrow(/audio-forge/);
});
test('repository descriptions cannot inject extra links or rows', () => {
  const projects = manifest.projects.map((p) => ({ ...p, tagline: '[test](example)\n| <img>' }));
  const md = renderOrgReadme({ ...manifest, projects }, hashes, '2026-11-04');
  expect(md).not.toContain('[test](');
  expect(md).not.toContain('\n\\| &lt;img&gt;');
  expect(md).toContain('\\| &lt;img&gt;');
});
test('the trailer is still recognised when the build ran outside git', () => {
  const noCommit = renderOrgReadme(
    { ...manifest, commit: null },
    hashes,
    '2026-11-04T10:00:00.000Z',
  );
  const nextDay = renderOrgReadme(
    { ...manifest, commit: null },
    hashes,
    '2026-11-05T10:00:00.000Z',
  );
  expect(noCommit).toContain('at commit unknown.');
  expect(bodyOf(noCommit)).not.toContain('Last updated');
  expect(readmeChanged(noCommit, nextDay)).toBe(false);
});
test('the four most recent releases are ordered by publication date', () => {
  const codecalc = manifest.projects.find((p) => p.slug === 'codecalc');
  if (!codecalc?.release) throw new Error('Missing fixture');
  const release = codecalc.release;
  const projects = [1, 5, 2, 4, 3].map((n) => ({
    ...codecalc,
    release: {
      ...release,
      tag: 'v' + String(n),
      published_at: '2026-09-0' + String(n) + 'T12:00:00Z',
    },
  }));
  const output = renderOrgReadme({ ...manifest, projects }, hashes, '2026-11-05');
  expect(output.match(/codecalc v\d/g)).toEqual([
    'codecalc v5',
    'codecalc v4',
    'codecalc v3',
    'codecalc v2',
  ]);
});
