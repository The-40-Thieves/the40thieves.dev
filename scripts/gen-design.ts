import { readFileSync, writeFileSync } from 'node:fs';

import postcss from 'postcss';
import { stringify } from 'yaml';

// Stitch accepts grouped palettes, but the Tailwind v4 exporter needs flat names.
const palette = {
  background: 'color-paper',
  'on-background': 'color-ink',
  surface: 'card',
  'surface-raised': 'surface',
  'soft-base': 'soft-base',
  muted: 'muted',
  outline: 'line',
  primary: 'primary',
  'on-primary': 'primary-foreground',
  'primary-hover': 'primary-hover',
  gold: 'accent',
  marker: 'folio-mark',
  supporting: 'folio-muted',
  'graph-ink': 'graph-ink',
  'board-ink': 'board-ink',
};

export function designTokens(css: string) {
  const base = new Map<string, string>();
  const light = new Map<string, string>();
  postcss.parse(css).walkDecls(/^--/, (decl) => {
    const parent = decl.parent;
    if (parent?.type === 'atrule' && parent.name === 'theme') base.set(decl.prop, decl.value);
    // A rule inside a media or supports query is conditional, so it cannot set the base palette.
    if (parent?.type !== 'rule' || parent.parent?.type !== 'root') return;
    if (parent.selector === ':root') base.set(decl.prop, decl.value);
    if (parent.selector === ":root[data-theme='light']") light.set(decl.prop, decl.value);
  });

  function token(name: string) {
    const value = base.get('--' + name);
    if (!value) throw new Error(`Missing CSS token --${name}`);
    return value;
  }

  function colors(prefix: '' | 'light-') {
    return Object.fromEntries(
      Object.entries(palette).map(([role, name]) => {
        const value = prefix ? (light.get('--' + name) ?? token(name)) : token(name);
        if (!/^#([a-f\d]{3}|[a-f\d]{6})$/i.test(value)) {
          throw new Error(`Expected a solid hex color for --${name}, found ${value}`);
        }
        return [prefix + role, value.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3')];
      }),
    );
  }

  function components(theme: '' | 'light-'): Record<string, Record<string, string>> {
    const color = (role: keyof typeof palette) => `{colors.${theme}${role}}`;
    return {
      [theme + 'page']: {
        backgroundColor: color('background'),
        textColor: color('on-background'),
      },
      [theme + 'panel']: {
        backgroundColor: color('soft-base'),
        rounded: '{rounded.panel}',
        textColor: color('on-background'),
      },
      [theme + 'divider']: { backgroundColor: color('outline') },
      [theme + 'metadata']: { textColor: color('muted') },
      [theme + 'link']: { textColor: color('gold') },
      [theme + 'button-secondary']: {
        backgroundColor: color('soft-base'),
        textColor: color('on-background'),
        rounded: '{rounded.control}',
      },
      [theme + 'button-primary']: {
        backgroundColor: color('primary'),
        textColor: color('on-primary'),
        rounded: '{rounded.control}',
      },
      [theme + 'button-primary-hover']: {
        backgroundColor: color('primary-hover'),
        textColor: color('on-primary'),
      },
      [theme + 'hero-action']: {
        backgroundColor: color('on-background'),
        textColor: color('background'),
        rounded: '{rounded.control}',
      },
      [theme + 'file-history']: { textColor: color('graph-ink') },
      [theme + 'handoff']: { textColor: color('board-ink') },
    };
  }

  const family = (name: string) => token(name).replace(/,.*$/, '').replace(/['"]/g, '');
  const spacing = Object.fromEntries(
    ['4', '8', '12', '16', '20', '24', '32', '48', '64'].map((size) => [
      `space-${size}`,
      token(`space-${size}`),
    ]),
  );
  return {
    version: 'alpha',
    name: 'The 40 Thieves',
    description: 'Open-source tools for coding agents, built by one developer.',
    colors: { ...colors(''), ...colors('light-') },
    typography: {
      display: { fontFamily: family('display'), fontWeight: 510, lineHeight: 1.1 },
      body: { fontFamily: family('font-sans'), fontSize: token('type-16') },
      label: { fontFamily: family('ui-mono'), fontSize: token('type-12'), lineHeight: 1.5 },
    },
    rounded: { control: token('radius-pill'), panel: token('soft-radius') },
    spacing,
    components: { ...components(''), ...components('light-') },
  };
}

export function syncDesign(css: string, markdown: string) {
  const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
  if (body.startsWith('---')) throw new Error('Check the DESIGN.md front matter delimiters');
  return `---\n${stringify(designTokens(css), { singleQuote: true })}---\n${body}`;
}

if (import.meta.main) {
  const path = new URL('../DESIGN.md', import.meta.url);
  const css = readFileSync(new URL('../apps/hub/src/styles/tokens.css', import.meta.url), 'utf8');
  const current = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  const updated = syncDesign(css, current);
  if (process.argv.includes('--check')) {
    if (current !== updated) {
      console.error('DESIGN.md tokens are stale. Run pnpm gen:design and review the diff.');
      process.exitCode = 1;
    }
  } else if (current !== updated) {
    writeFileSync(path, updated);
  }
}
