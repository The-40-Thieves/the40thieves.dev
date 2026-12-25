import { expect, test } from '@playwright/test';
test.use({ serviceWorkers: 'block' });
for (const slug of ['reliquary-tc', 'audio-forge']) {
  for (const [width, theme] of [
    [390, 'light'],
    [1360, 'dark'],
  ] as const) {
    test(slug + ' isolated browser build ' + theme, async ({ page, baseURL }) => {
      const failures: string[] = [];
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((t) => {
        if (location.hostname === 'the40thieves.dev') localStorage.setItem('the40thieves.theme', t);
      }, theme);
      page.on('pageerror', (e) => failures.push(e.message));
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        const local =
          url.origin === 'https://sandbox.the40thieves.dev'
            ? 'http://127.0.0.1:8968'
            : url.origin === 'https://the40thieves.dev'
              ? baseURL
              : null;
        if (!local || route.request().method() !== 'GET') {
          failures.push(url.hostname);
          return route.abort();
        }
        return route.fulfill({
          response: await route.fetch({ url: local + url.pathname + url.search, maxRedirects: 0 }),
        });
      });
      await page.goto('https://the40thieves.dev/' + slug + '/try/');
      const frame = page.frameLocator('iframe');
      await expect(frame.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(frame.getByRole('status')).toContainText(
        slug === 'audio-forge' ? 'Ready' : '200 notes indexed',
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect(failures).toEqual([]);
    });
  }
}
test('showcase video loads only on request with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const videos: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('summit-instrument.mp4')) videos.push(r.url());
  });
  await page.goto('/changelog/');
  await page.locator('#show summary').click();
  expect(videos).toHaveLength(0);
  await page.getByRole('button', { name: 'Play animation' }).click();
  await expect(page.locator('#show video')).toHaveJSProperty('paused', false);
  await page.locator('#show summary').click();
  await expect(page.locator('#show video')).toHaveJSProperty('paused', true);
});
test('WebGL project face and ridge can be switched from the keyboard', async ({ page }) => {
  await page.goto('/reliquary-tc/');
  await page.getByRole('button', { name: '3D ridge', exact: true }).click();
  const face = page.getByRole('button', { name: 'Instrument', exact: true });
  await expect(face).toBeVisible({ timeout: 15000 });
  await face.press('Enter');
  await expect(face).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(face).toBeHidden();
});
