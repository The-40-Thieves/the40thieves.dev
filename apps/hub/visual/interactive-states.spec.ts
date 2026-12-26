import { expect, test } from '@playwright/test';

for (const theme of ['dark', 'light']) {
  for (const width of [390, 1280]) {
    test.describe(theme + ' at ' + String(width) + 'px', () => {
      test.use({ viewport: { width, height: 900 } });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((name) => {
          localStorage.setItem('the40thieves.theme', name);
        }, theme);
      });

      test('project-only search stays usable without the catalog', async ({ page }) => {
        await page.route('**/search.json', (route) => route.fulfill({ status: 503 }));
        await page.goto('/');
        await page.keyboard.press('Control+k');
        const search = page.locator('#search-dialog');
        await expect(search.getByText(/Project search only/)).toBeVisible();
        await expect(search.locator('#early-search')).toBeFocused();
        await page.evaluate(() => document.fonts.ready);
        await expect(search).toHaveScreenshot(`quick-search-${theme}-${String(width)}.png`);
        await search.locator('#early-search').fill('agent graph');
        await search.getByRole('link', { name: 'Agent Graph' }).click();
        await expect(page).toHaveURL(/\/agent-graph\/$/);
      });

      test('open benchmark panels show the selected units and range', async ({ page }) => {
        for (const slug of ['alexandria-mcp', 'reliquary-tc']) {
          await page.goto('/' + slug + '/benchmarks/');
          const lens = page.locator('.lens');
          await lens.locator('summary').press('Enter');
          const options = lens.getByRole('radio');
          await options.first().focus();
          await page.keyboard.press('ArrowRight');
          await expect(options.nth(1)).toBeChecked();
          await expect(lens.locator('.reading-panel:visible .scale')).toBeVisible();
          await lens.evaluate((el) => {
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
          });
          await page.evaluate(() => document.fonts.ready);
          await expect(lens).toHaveScreenshot(`measure-${slug}-${theme}-${String(width)}.png`);
        }
      });
    });
  }
}
