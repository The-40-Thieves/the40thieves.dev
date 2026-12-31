import stylelint from 'stylelint';
import { expect, test } from 'vitest';

test.each(['css', 'astro'])('hub %s uses shared design tokens', async (ext) => {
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
  expect(await rules('dot CanvasText', 'text-emphasis')).toContain(
    'declaration-property-value-disallowed-list',
  );
  expect(await rules('1px ButtonText', '-webkit-text-stroke')).toContain(
    'declaration-property-value-disallowed-list',
  );
  for (const [property, value] of [
    ['outline-offset', '-2px'],
    ['outline-offset', 'var(--offset, 3px)'],
    ['min-height', '44px'],
    ['min-width', '44px'],
    ['min-block-size', '44px'],
    ['min-inline-size', '44px'],
    ['font', '500 14px/1.5 var(--font-sans)'],
    ['font-size', 'clamp(1rem, 3cqi, 24px)'],
    ['margin', 'auto -8px 0'],
    ['padding-inline-end', 'var(--space-12, .75rem)'],
    ['padding', '0 6vw'],
    ['margin-block', '5%'],
    ['row-gap', 'calc(var(--space-8) + 1px)'],
    ['gap', '0 1em'],
    ['transition', 'color 160ms, transform .2s ease'],
    ['animation', 'arrive 1s linear'],
    ['animation-delay', '-0.1s'],
    ['transition-duration', 'var(--motion-control, 200ms)'],
  ] as const) {
    expect(await rules(value, property)).toContain('declaration-property-value-disallowed-list');
  }
  expect(await rules('500 var(--type-14)/1.5 var(--font-sans)', 'font')).toEqual([]);
  expect(await rules('0 auto', 'margin')).toEqual([]);
  expect(await rules('calc(-1 * var(--space-8))', 'margin-top')).toEqual([]);
  expect(await rules('var(--space-8) var(--space-12)', 'gap')).toEqual([]);
  expect(await rules('transform var(--motion-control)', 'transition')).toEqual([]);
  expect(await rules('transform var(--motion-dial) var(--ease-dial)', 'transition')).toEqual([]);
  expect(
    await rules('rotate var(--motion-control) cubic-bezier(0, 0, 1, 1)', 'transition'),
  ).toContain('function-disallowed-list');
  expect(
    await rules('var(--ease-scene, cubic-bezier(0, 0, 1, 1))', 'animation-timing-function'),
  ).toContain('function-disallowed-list');
  expect(await rules('var(--touch-target)', 'min-height')).toEqual([]);
  expect(await rules('144px', 'min-width')).toEqual([]);
  expect(await rules('calc(-1 * var(--space-2))', 'outline-offset')).toEqual([]);
  expect(await rules('0', 'outline-offset')).toEqual([]);
  expect(await rules('none !important', 'animation')).toEqual([]);
});
