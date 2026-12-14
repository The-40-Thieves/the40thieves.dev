// CSS Color 4 system colors. Allow references such as var(--canvas).
const systemColor =
  /(?:^|[\s,(])(?:accentcolor(?:text)?|activetext|button(?:border|face|text)|canvas(?:text)?|field(?:text)?|graytext|highlight(?:text)?|linktext|mark(?:text)?|selecteditem(?:text)?|visitedtext)(?=$|[\s,)])/i;

export default {
  ignoreFiles: ['apps/hub/src/styles/tokens.css'],
  overrides: [{ files: ['**/*.astro'], customSyntax: 'postcss-html' }],
  rules: {
    'color-no-hex': true,
    'color-named': 'never',
    'function-disallowed-list': ['/^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk)$/i'],
    'declaration-property-value-disallowed-list': {
      '/^(?:--|.*color$|background|border|outline|fill|stroke|.*shadow$|(?:-webkit-)?text-(?:decoration|emphasis|stroke)|column-rule|filter|mask)/i':
        [systemColor],
      '/^(?:-(?:webkit|moz|o)-)?(?:animation|transition)(?:-duration|-delay)?$/i': [
        /(?:^|[\s,(*+/])[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?m?s\b/i,
      ],
    },
  },
};
