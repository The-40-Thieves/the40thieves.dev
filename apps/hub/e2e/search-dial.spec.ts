import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const path = '/reliquary-tc/#search-dial';
test('local index works offline and the dial follows the selected result', async ({
  page,
  context,
}) => {
  await page.goto(path);
  const root = page.locator('#search-dial');
  const count = root.getByRole('status');
  await expect(count).toHaveText('40 of 200 notes');
  const input = root.getByRole('searchbox');
  const face = root.getByRole('button', { name: 'Show next matching note' });
  const requests: string[] = [];
  page.on('request', (req) => {
    if (['xhr', 'fetch', 'ping'].includes(req.resourceType())) requests.push(req.url());
  });
  await context.setOffline(true);
  await input.fill('jUNiper');
  await expect(count).toHaveText('20 of 200 notes');
  await expect(root.locator('[data-note]')).toContainText('Juniper');
  await face.press('ArrowLeft');
  await expect(root.locator('[data-position]')).toHaveText('20 / 20');
  await face.press('ArrowRight');
  await expect(root.locator('[data-position]')).toHaveText('1 / 20');
  await face.click();
  await expect(root.locator('[data-position]')).toHaveText('2 / 20');
  const rect = await face.boundingBox();
  if (!rect) throw new Error('No dial');
  await page.mouse.move(rect.x + rect.width * 0.5, rect.y + rect.height * 0.1);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.9, rect.y + rect.height * 0.5, { steps: 8 });
  await page.mouse.up();
  await expect(root.locator('[data-position]')).toHaveText('7 / 20');
  await input.fill('nonesuch');
  await expect(count).toHaveText('0 of 200 notes');
  await expect(face).toBeDisabled();
  await root.getByRole('button', { name: 'All', exact: true }).click();
  await expect(count).toHaveText('200 of 200 notes');
  await expect(root.locator('[data-sweep]')).toHaveCSS('stroke-dashoffset', '0px');
  expect(requests).toEqual([]);
  await expect(page).toHaveURL(/reliquary-tc\/#search-dial$/);
});
test('the search recovers if the worker could not load', async ({ page }) => {
  await page.route('**/dial.worker-*.js', (route) => route.abort(), { times: 1 });
  await page.goto(path);
  await page.getByRole('button', { name: 'Retry search' }).click();
  await expect(page.locator('#search-dial [data-count]')).toHaveText('40 of 200 notes');
});
test('small screen touch controls and both themes work with motion reduced', async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    viewport: { width: 320, height: 760 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  await page.goto(path);
  const root = page.locator('#search-dial');
  await root.getByRole('button', { name: 'Guide', exact: true }).tap();
  await expect(root.getByRole('status')).toHaveText('60 of 200 notes');
  await root.getByRole('button', { name: 'Show next matching note' }).tap();
  await expect(root.locator('[data-position]')).toHaveText('2 / 60');
  await expect(root.locator('[data-pointer]')).toHaveCSS('transition-duration', '0s');
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.locator('#theme-toggle').tap();
    await expect(root.locator('.render')).toHaveCSS(
      'background-image',
      new RegExp('search-' + theme + '-480'),
    );
    await expect(root.locator('[data-position]')).toHaveText('2 / 60');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const result = await new AxeBuilder({ page }).include('#search-dial').analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }
  await ctx.close();
});
