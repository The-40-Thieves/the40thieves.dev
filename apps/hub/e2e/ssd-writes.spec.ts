import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('the Aetheris instrument opens a keyboard-operated example', async ({ page }) => {
  await page.goto('/aetheris-rs/');
  await page.getByRole('link', { name: /Check disk activity/ }).click();
  await expect(page).toHaveURL(/\/aetheris-rs\/#demo$/);
  const demo = page.getByRole('group', { name: 'Compare SSD writes' });
  const estimate = demo.getByRole('radio', { name: 'Estimate 88 MB' });
  await expect(estimate).toBeChecked();
  await expect(estimate).toHaveAccessibleDescription(/128 MB during the run − 40 MB at idle/);
  await estimate.press('ArrowLeft');
  await expect(demo.getByRole('radio', { name: 'Idle 40 MB' })).toBeChecked();
  await expect(demo.getByText(/with the model off/)).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(demo.getByRole('radio', { name: 'Model run 128 MB' })).toBeChecked();
  await expect(demo.getByText(/250 NVMe units/)).toBeVisible();
  await expect(demo.getByText(/with the model off/)).toBeHidden();
});

test('the comparison links to the guide only when it is published', async ({ page, request }) => {
  const response = await request.get('/guide-index.json');
  expect(response.ok()).toBe(true);
  const { pages } = (await response.json()) as { pages: { id: string; href: string }[] };
  const guide = pages.find(({ id }) => id === 'aetheris-rs/ssd-writes');
  await page.goto('/aetheris-rs/');
  const link = page.locator('#demo').getByRole('link', { name: 'Compare your own readings' });
  if (guide) await expect(link).toHaveAttribute('href', guide.href);
  else await expect(link).toHaveCount(0);
});

test.describe('static project page', () => {
  test.use({ javaScriptEnabled: false });
  test('switching readings works without scripts on small screens', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/aetheris-rs/#demo');
    const demo = page.locator('#demo');
    await demo.locator('label').filter({ hasText: 'Model run' }).click();
    await expect(demo.getByText(/250 NVMe units/)).toBeVisible();
    await demo.locator('label').filter({ hasText: 'Estimate' }).click();
    await expect(demo.getByText(/128 MB during the run/)).toBeVisible();
    await expect(demo.getByRole('radio')).toHaveCount(3);
    const heights = await demo.locator('.numbers span').evaluateAll((ticks) =>
      ticks.map((tick) => {
        const range = document.createRange();
        range.selectNodeContents(tick);
        return range.getBoundingClientRect().height;
      }),
    );
    expect(heights).toHaveLength(5);
    expect(new Set(heights).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
});
