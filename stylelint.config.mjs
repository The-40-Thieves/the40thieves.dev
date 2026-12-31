// CSS Color 4 system colors. Allow references such as var(--canvas).
const systemColor =
  /(?:^|[\s,(])(?:accentcolor(?:text)?|activetext|button(?:border|face|text)|canvas(?:text)?|field(?:text)?|graytext|highlight(?:text)?|linktext|mark(?:text)?|selecteditem(?:text)?|visitedtext)(?=$|[\s,)])/i;

// Require a token for lengths and percentages, including in calc() and var()
// fallbacks. Leave unitless zero, font weights and line-height ratios alone.
const literalLength = /(?:^|[\s,(*+/])[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?(?:[a-z]+|%)(?=$|[\s,)*/])/i;

export default {
  ignoreFiles: ['apps/hub/src/styles/tokens.css'],
  overrides: [{ files: ['**/*.astro'], customSyntax: 'postcss-html' }],
  rules: {
    'color-no-hex': true,
    'color-named': 'never',
    'function-disallowed-list': [
      '/^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk)$/i',
      '/^cubic-bezier$/i',
    ],
    'declaration-property-value-disallowed-list': {
      '/^outline-offset$/i': [literalLength],
      '/^min-(?:height|width|block-size|inline-size)$/i': [/^44px$/i],
      '/^border(?:-.*)?-radius$/i': [/(?:^|[\s,(])\d*\.?\d+(?:px|rem|em)\b/i],
      '/^(?:font(?:-size)?|(?:margin|padding)(?:-(?:top|bottom|left|right|(?:block|inline)(?:-start|-end)?))?|(?:grid-)?(?:column-|row-)?gap)$/i':
        [literalLength],
      '/^(?:--|.*color$|background|border|outline|fill|stroke|.*shadow$|(?:-webkit-)?text-(?:decoration|emphasis|stroke)|column-rule|filter|mask)/i':
        [systemColor],
      '/^(?:-(?:webkit|moz|o)-)?(?:animation|transition)(?:-duration|-delay)?$/i': [
        /(?:^|[\s,(*+/])[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?m?s\b/i,
      ],
    },
  },
};
