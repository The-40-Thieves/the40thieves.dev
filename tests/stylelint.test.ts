import stylelint from 'stylelint';
import { expect, test } from 'vitest';

test.each(['css', 'astro'])('hub %s uses color and motion tokens', async (ext) => {
  const rules = async (value: string, property = 'background') => {
    const css = `.panel { ${property}: ${value}; }`;
    const { results } = await stylelint.lint({
      code: ext === 'css' ? css : `<div class="panel"></div><style>${css}</style>`,
      codeFilename: `apps/hub/src/pages/panel.${ext}`,
    });
    return results.flatMap((result) => result.warnings.map((warning) => warning.rule));
  };
  expect(await rules('#fed')).toContain('color-no-hex');
  expect(await rules('black')).toContain('color-named');
  for (const literal of ['rgb(200 50 30)', 'oklch(50% 0.2 30)', 'device-cmyk(0 1 0 0)']) {
    expect(await rules(literal)).toContain('function-disallowed-list');
  }
  for (const keyword of ['CanvasText', 'canvas', 'var(--ink, ButtonFace)']) {
    expect(await rules(keyword)).toContain('declaration-property-value-disallowed-list');
  }
  expect(await rules('color-mix(in srgb, var(--canvas), transparent)')).toEqual([]);
  for (const [property, value] of [
    ['transition', 'color 160ms, transform .2s ease'],
    ['animation', 'arrive 1s linear'],
    ['animation-delay', '-0.1s'],
    ['transition-duration', 'var(--motion-control, 200ms)'],
  ] as const) {
    expect(await rules(value, property)).toContain('declaration-property-value-disallowed-list');
  }
  expect(await rules('transform var(--motion-control)', 'transition')).toEqual([]);
  expect(await rules('none !important', 'animation')).toEqual([]);
});

test('text shorthands require tokens for system colors', async () => {
  const { results } = await stylelint.lint({
    code: '.label { text-emphasis: dot CanvasText; -webkit-text-stroke: 1px ButtonText; }',
    codeFilename: 'apps/hub/src/styles/label.css',
  });
  expect(results.flatMap((result) => result.warnings.map((warning) => warning.rule))).toEqual([
    'declaration-property-value-disallowed-list',
    'declaration-property-value-disallowed-list',
  ]);
});
