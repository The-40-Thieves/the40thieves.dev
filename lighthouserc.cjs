// Lighthouse CI serves the built hub from disk and runs each page five times.
// Categories require 95, except mobile Best Practices which requires 100.
// Check the landscape pages and Alexandria under both desktop and mobile emulation.
const mobile = process.env.HUB_LIGHTHOUSE_MOBILE === '1';
const categories = ['performance', 'accessibility', 'best-practices', 'seo'];
const maximum = (maxNumericValue) => [
  'error',
  { maxNumericValue, aggregationMethod: 'median-run' },
];

module.exports = {
  ci: {
    collect: {
      staticDistDir: 'apps/hub/dist/client',
      // The local static server replaces the origin. Mobile uses Lighthouse's default emulation.
      url: mobile
        ? [
            'http://localhost/',
            'http://localhost/projects/',
            'http://localhost/reliquary-tc/',
            'http://localhost/alexandria/try/',
          ]
        : [
            'http://localhost/',
            'http://localhost/projects/',
            'http://localhost/reliquary-tc/',
            'http://localhost/codecalc/',
            'http://localhost/alexandria/try/',
          ],
      numberOfRuns: 5,
      settings: mobile ? {} : { preset: 'desktop' },
    },
    assert: {
      assertions: {
        ...Object.fromEntries(
          categories.map((name) => [
            `categories:${name}`,
            [
              'error',
              {
                minScore: mobile && name === 'best-practices' ? 1 : 0.95,
                aggregationMethod: mobile ? 'median' : 'median-run',
              },
            ],
          ]),
        ),
        'largest-contentful-paint': maximum(2500),
        'cumulative-layout-shift': maximum(0.1),
        'resource-summary:script:size': maximum(150_000),
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: '.lighthouseci',
    },
  },
};
