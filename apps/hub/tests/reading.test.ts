import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Manifest } from '@the40thieves/schemas';
import { reading } from '../src/lib/reading.ts';

const file = (path: string) => readFileSync('dist/client/' + path, 'utf8');
const manifest = JSON.parse(file('manifest.json')) as Manifest;
const search = JSON.parse(file('search.json')) as { href: string }[];
const informational = new Set([
  'own-the-house',
  'github',
  'morgiana',
  'specter',
  'the40thieves-dev',
]);

test('every catalog entry has a first task and a documented Wiki decision', () => {
  const coverage = readFileSync('../../docs/project-coverage.md', 'utf8');
  for (const project of manifest.projects) {
    expect(reading[project.slug], project.slug).toBeDefined();
    expect(coverage).toContain('[' + project.slug + '](' + project.repo + ')');
  }
  expect(manifest.projects.find((p) => p.slug === 'github')?.release).toBeNull();
});

test.each(Object.keys(reading))(
  '%s has consistent reading links across the project, Markdown, search and MCP manifest',
  (slug) => {
    const project = manifest.projects.find((p) => p.slug === slug);
    if (!project) throw new Error('Missing project ' + slug);
    const html = file(slug + '/index.html');
    const markdown = file(slug + '.md');
    const start = reading[slug];
    if (!start) throw new Error('Missing first task');
    expect(html).toContain('id="first-task"');
    expect(html).toContain(start.title);
    expect(markdown).toContain(start.task);
    if (slug === 'morgiana') {
      const source = project.repo + '/tree/main/src';
      expect(project.docs).toBeNull();
      expect(html).toContain('href="' + source + '"');
      expect(markdown).toContain(source);
      expect(markdown).not.toContain('- Documentation:');
      expect(search.some((d) => d.href === project.page)).toBe(true);
    } else {
      if (!project.docs) throw new Error('Missing documentation for ' + slug);
      expect(html).toContain('href="' + project.docs + '"');
      expect(markdown).toContain('- Documentation: ' + project.docs + '\n');
      expect(search.filter((d) => d.href === project.docs)).toHaveLength(1);
    }
    const install = !informational.has(slug);
    expect(html.includes('id="install"')).toBe(install);
    expect(markdown.includes('## Install\n')).toBe(install);
    expect(search.some((d) => d.href === '/' + slug + '/#install')).toBe(install);
    expect(Object.values(project.install).some(Boolean)).toBe(install);
  },
);
