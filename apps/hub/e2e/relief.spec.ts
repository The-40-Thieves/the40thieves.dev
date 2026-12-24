import { expect, test } from '@playwright/test';

test('the switch and search keep their shape with motion disabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/projects/');
  const toggle = page.locator('#theme-toggle');
  const thumb = toggle.locator('svg');
  const offset = () =>
    thumb.evaluate((icon) => {
      const button = icon.closest('button');
      if (!button) throw new Error('Missing theme button');
      return icon.getBoundingClientRect().left - button.getBoundingClientRect().left;
    });
  const initial = await offset();
  await toggle.press('Space');
  await expect(toggle).toHaveAccessibleName('Switch to dark mode');
  expect(await offset()).toBeLessThan(initial);
  await expect(thumb).toHaveCSS('transition-duration', '0s');
  await toggle.press('Space');
  expect(await offset()).toBe(initial);

  await page.locator('#search-toggle').click();
  await expect(page.locator('[cmdk-input]')).toBeFocused();
  await expect(page.locator('#search-dialog [data-slot="input-group"]')).toHaveCSS(
    'box-shadow',
    /inset/,
  );
  await page.keyboard.press('Escape');
  await expect(page.locator('#search-toggle')).toBeFocused();
});

test('the theme control stays identifiable without shadows', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Switch to light mode' });
  await expect(toggle.locator('svg')).toHaveCSS('outline-style', 'solid');
  await toggle.press('Enter');
  await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeFocused();
});
