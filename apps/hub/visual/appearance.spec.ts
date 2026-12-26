import { test, expect } from '@playwright/test';

for (const theme of ['dark', 'light']) {
  test('brand, workflow and search in ' + theme, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 780 });
    await page.goto('/');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.dawn')).toHaveScreenshot('landing-' + theme + '.png');
    // Fit the complete index so the sticky header cannot obscure a row during capture.
    await page.setViewportSize({ width: 1200, height: 2000 });
    await expect(page.locator('#projects .repositories')).toHaveScreenshot(
      'directory-' + theme + '.png',
    );
    await page.setViewportSize({ width: 1200, height: 780 });
    await page.goto('/agent-graph/');
    await page.locator('.trail').scrollIntoViewIfNeeded();
    await expect(page.locator('.trail')).toHaveScreenshot('workflow-' + theme + '.png');
    await page.keyboard.press('Control+k');
    await page.locator('[cmdk-input]').fill('file history');
    await expect(page.locator('.destination-preview h3')).toHaveText('Agent Graph');
    await expect(page.locator('#search-dialog')).toHaveScreenshot('search-' + theme + '.png');
  });
  test('Tool Atlas and Stack Builder in ' + theme, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto('/tools/');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('combobox', { name: 'Client', exact: true })).toBeEnabled();
    await expect(page.locator('#builder')).toContainText('Your stack is empty');
    await expect(page.locator('.ta-horizon')).toHaveScreenshot('armillary-' + theme + '.png');
    await expect(page.locator('#builder')).toHaveScreenshot('builder-' + theme + '.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.ta-horizon')).toHaveScreenshot(
      'armillary-mobile-' + theme + '.png',
    );
  });
  test('project discovery and measured results in ' + theme, async ({ page }) => {
    // Fit the complete map including the new build inputs below the installation routes.
    await page.setViewportSize({ width: 1280, height: 1800 });
    await page.goto('/projects/');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#projects .intro')).toHaveScreenshot('horizon-' + theme + '.png');
    await page.locator('#project-map > summary').click();
    await expect(page.locator('#project-map')).toHaveScreenshot('map-' + theme + '.png');
    await page.setViewportSize({ width: 768, height: 960 });
    await page.goto('/alexandria-mcp/benchmarks/');
    await expect(page.locator('article .reading')).toHaveScreenshot(
      'benchmark-tablet-' + theme + '.png',
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/reliquary-tc/benchmarks/');
    await expect(page.locator('article .reading')).toHaveScreenshot(
      'benchmark-mobile-' + theme + '.png',
    );
  });
  test('finder and release stage in ' + theme, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1100 });
    await page.goto('/projects/');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#projects .intro')).toHaveScreenshot(
      'horizon-mobile-' + theme + '.png',
    );
    await page.locator('#finder summary').click();
    await page.locator('#finder select').selectOption('audio-forge');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#finder')).toHaveScreenshot('finder-' + theme + '.png');
    await page.goto('/changelog/');
    await page.locator('#show summary').click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#show')).toHaveScreenshot('showcase-' + theme + '.png');
  });
  test('design library introduction in ' + theme, async ({ page }) => {
    await page.goto('/design/library/');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator('.page-intro')).toHaveScreenshot(
        'library-' + theme + '-' + String(width) + '.png',
      );
    }
  });
  test('search dial and instrument details in ' + theme, async ({ page }) => {
    await page.setViewportSize({ width: 1080, height: 920 });
    await page.goto('/reliquary-tc/#search-dial');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#search-dial [data-query]').filter({ hasText: 'Deploy' }).click();
    await expect(page.locator('#search-dial [data-count]')).toHaveText('20 of 200 notes');
    await expect(page.locator('#search-dial')).toHaveScreenshot('dial-' + theme + '.png');
    await page.goto('/codecalc/#demo');
    const study = page.locator('[data-study]');
    await study.scrollIntoViewIfNeeded();
    await study.locator('img:visible').evaluate((img) => (img as HTMLImageElement).decode());
    await expect(study).toHaveScreenshot('instrument-' + theme + '.png');
  });
  test('project introduction in ' + theme, async ({ page }) => {
    await page.goto('/reliquary-tc/');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('.stage')).toHaveScreenshot(
        'reliquary-' + theme + '-' + String(width) + '.png',
      );
    }
  });
  test('compact header and the sample decision in ' + theme, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/reliquary-tc/#sample-vault-search');
    if (theme === 'light') await page.locator('#theme-toggle').click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.masthead')).toHaveScreenshot('header-' + theme + '.png');
    await expect(page.locator('.memory')).toHaveScreenshot('memory-' + theme + '.png');
  });
}
