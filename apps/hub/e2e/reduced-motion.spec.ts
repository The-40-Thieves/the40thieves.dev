import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('reduced motion skips the timeline and leaves the vault ticks still', async ({ page }) => {
  const chunks: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/atlas-motion.')) chunks.push(request.url());
  });
  await page.goto('/');
  await page.locator('#repo-filter').focus();
  await expect(page.locator('.dawn')).not.toHaveAttribute('data-survey');
  expect(chunks).toEqual([]);
  await expect(page.locator('.approach.changed[data-reached]')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  await page.goto('/reliquary-tc/');
  const hero = page.locator('.hero').filter({ has: page.locator('.dial .ticks') });
  const ticks = hero.locator('.ticks');
  await hero.dispatchEvent('vault-recall');
  await expect(ticks).toHaveCSS('transform', /matrix/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ticks).toHaveCSS('transform', 'none');
  await hero.dispatchEvent('vault-recall');
  await expect(ticks).toHaveCSS('transform', 'none');
});

const paths = [
  '/',
  '/missing-visual-route/',
  '/projects/',
  '/reliquary-tc/benchmarks/',
  '/alexandria-mcp/benchmarks/',
  '/tools/',
  '/codecalc/try/',
  '/aetheris-rs/',
  '/deepmind-math-ds/',
  '/github/',
  '/homebrew-tap/',
  '/scoop-bucket/',
  '/suavecitos-soundboost-ai-toolkit/',
  '/the40thieves-dev/',
  '/agent-graph/',
  '/caravanserai/',
  '/own-the-house/',
  '/alexandria-mcp/',
  '/alexandria/sources/',
  '/alexandria/try/',
  '/audio-forge/',
  '/changelog/',
  '/codecalc/',
  '/design/library/',
  '/reliquary-tc/',
];

for (const path of paths) {
  test(`reduced motion prevents animations on ${path} and during theme changes`, async ({
    page,
  }) => {
    // Observe from the first paint so even a short entrance effect leaves a trace.
    await page.addInitScript(() => {
      for (const event of ['animationstart', 'transitionrun']) {
        document.addEventListener(
          event,
          (e) => {
            document.documentElement.setAttribute('data-test-motion', e.type);
          },
          true,
        );
      }
    });
    const response = await page.goto(path);
    expect(response?.status()).toBe(path === '/missing-visual-route/' ? 404 : 200);
    await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    const active = await page.evaluate(async () => {
      await new Promise<number>((resolve) => {
        requestAnimationFrame(resolve);
      });
      await new Promise<number>((resolve) => {
        requestAnimationFrame(resolve);
      });
      return document.getAnimations().map((animation) => animation.playState);
    });
    expect(active).toEqual([]);
    await expect(page.locator('[data-test-motion]')).toHaveCount(0);
  });
}
