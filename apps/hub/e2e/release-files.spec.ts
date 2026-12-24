import { test, expect } from '@playwright/test';

test('release groups open without scripts and have matching Markdown links', async ({
  browser,
}) => {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 780 },
  });
  try {
    for (const slug of ['codecalc', 'reliquary-tc', 'alexandria-mcp']) {
      await page.goto('/' + slug + '/');
      const section = page.locator('section[aria-labelledby="release"]');
      const all = section.locator('.all');
      await expect(all).toHaveAttribute('href', /github\.com\/The-40-Thieves\/[^/]+\/releases\//i);
      const twin = await page.request.get('/' + slug + '.md');
      expect(twin.ok()).toBe(true);
      const md = await twin.text();
      const groups = section.locator('details');
      expect(await groups.count()).toBeGreaterThan(0);
      for (const group of await groups.all()) {
        const summary = group.locator('summary');
        const files = group.locator('li a');
        await summary.press('Enter');
        await expect(files.first()).toBeVisible();
        await expect(summary.locator('span')).toHaveText(String(await files.count()));
        for (const link of await files.evaluateAll((links) =>
          links.map((link) => link.getAttribute('href')),
        )) {
          expect(link).toMatch(/^https:\/\/github\.com\//);
          expect(md).toContain(link);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      }
    }
  } finally {
    await page.close();
  }
});
