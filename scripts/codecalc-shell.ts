import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { repoRoot } from './lib/policy.ts';

const root = resolve(repoRoot, 'workers/sandbox/public');
const worker = resolve(root, 'codecalc/sw.js');
const paths = [
  '/codecalc/',
  '/codecalc/register.js',
  '/codecalc/register.css',
  '/codecalc/lab.js',
  '/codecalc/lab.css',
  '/codecalc/runner.js',
  '/codecalc/manifest.webmanifest',
  '/codecalc/icon.svg',
  '/contract/v1.js',
  '/capabilities.js',
];

export function shellSource() {
  const rows = paths.map((path) => {
    const file = path.endsWith('/') ? path + 'index.html' : path;
    const hash = createHash('sha256')
      .update(readFileSync(root + file))
      .digest('base64');
    return "  ['" + path + "', '" + hash + "'],";
  });
  const version = createHash('sha256').update(rows.join('')).digest('hex').slice(0, 16);
  const src = readFileSync(worker, 'utf8');
  const generated = [
    "const shell = 'codecalc-shell-" + version + "';",
    '// prettier-ignore',
    'const pages = new Map([',
    ...rows,
    ']);',
  ].join('\n');
  return src.replace(
    /\/\/ BEGIN SHELL[\s\S]*?\/\/ END SHELL/,
    '// BEGIN SHELL\n' + generated + '\n// END SHELL',
  );
}
if (import.meta.main) writeFileSync(worker, shellSource());
