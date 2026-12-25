import { expect, test } from '@playwright/test';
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
test('closing the showcase during loading leaves a playable button', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/summit-instrument.mp4', async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto('/changelog/');
  const summary = page.locator('#show summary');
  await summary.click();
  const button = page.locator('#show .play');
  try {
    const requested = page.waitForRequest('**/summit-instrument.mp4');
    await button.click();
    await requested;
    await summary.click();
    await expect(page.locator('#show video')).toHaveJSProperty('paused', true);
    await summary.click();
    await expect(button).toHaveText('Play animation');
  } finally {
    release();
  }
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
