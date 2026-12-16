import { readFileSync } from 'node:fs';

import { expect, test } from 'vitest';

import { designTokens, syncDesign } from '../scripts/gen-design.ts';

const css = readFileSync(new URL('../apps/hub/src/styles/tokens.css', import.meta.url), 'utf8');
const brief = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8').replaceAll(
  '\r\n',
  '\n',
);

test('the checked-in Stitch brief matches the hub and preserves hand-written guidance', () => {
  expect(syncDesign(css, brief)).toBe(brief);
  const prose = '## Overview\n\nKeep the logo.\n\n---\n\n## Colors\n';
  const generated = syncDesign(css, prose);
  expect(generated.endsWith(prose)).toBe(true);
  expect(syncDesign(css, generated)).toBe(generated);
});

test('the light palette follows its overrides and inherits shared tokens', () => {
  const changed = css.replace(/--primary: #[a-f\d]+;/, '--primary: #123456;');
  const { colors } = designTokens(changed);
  expect(colors.primary).toBe('#123456');
  expect(colors['light-primary']).toBe(designTokens(css).colors['light-primary']);
  expect(colors['light-on-primary']).toBe(colors['on-primary']);
  expect(colors.background).not.toBe(colors['light-background']);
  expect(syncDesign(changed, brief)).not.toBe(brief);
});

test('conditional root rules do not replace the base palette', () => {
  const nested = `${css}
@media (prefers-color-scheme: dark) {
  :root { --primary: #123456; }
  :root[data-theme='light'] { --primary: #654321; }
}`;
  expect(designTokens(nested)).toEqual(designTokens(css));
});

test('component references resolve in the portable palette and use exportable names', () => {
  const tokens = designTokens(css);
  for (const name of Object.keys(tokens.colors)) expect(name).toMatch(/^[a-z0-9-]+$/);
  for (const props of Object.values(tokens.components)) {
    for (const ref of Object.values(props)) {
      expect(tokens).toHaveProperty(ref.slice(1, -1));
    }
  }
});

test('missing or unportable theme values fail before writing the brief', () => {
  expect(() => designTokens(css.replaceAll('--accent:', '--unmapped:'))).toThrow('--accent');
  expect(() => designTokens(css.replace(/--primary: .*?;/, '--primary: var(--red);'))).toThrow(
    '--primary',
  );
});
