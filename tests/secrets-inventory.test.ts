import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

import { repoRoot } from '../scripts/lib/policy.ts';

test('the hub inventory lists each workflow secret name once', () => {
  const workflows = join(repoRoot, '.github/workflows');
  const names = new Set<string>();
  for (const file of readdirSync(workflows).filter((name) => /\.ya?ml$/.test(name))) {
    const yaml = readFileSync(join(workflows, file), 'utf8');
    for (const expression of yaml.matchAll(/\$\{\{([\s\S]*?)\}\}/g)) {
      for (const match of expression[0].matchAll(/\bsecrets(?:\.|\[\s*['"])(\w+)/gi)) {
        if (match[1]) names.add(match[1].toUpperCase());
      }
    }
  }
  const doc = readFileSync(join(repoRoot, 'docs/secrets-inventory.md'), 'utf8');
  const rows = [...doc.matchAll(/^\|\s*`([A-Z0-9_]+)`\s*\|/gm)].map((match) => match[1]);
  expect(rows.sort()).toEqual([...names].sort());
});
