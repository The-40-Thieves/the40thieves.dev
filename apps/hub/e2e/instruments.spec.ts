import { expect, test } from '@playwright/test';
test('finder picks projects, guides and examples on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/projects/');
  const find = page.locator('#finder');
  await find.locator('summary').click();
  await find.locator('select').selectOption('reliquary-tc');
  await expect(find.locator('a:visible')).toHaveAttribute('href', '/reliquary-tc/');
  await find.getByRole('button', { name: 'Guide' }).click();
  await expect(find.locator('a:visible')).toHaveAttribute('href', /^https:/);
  await find.getByRole('button', { name: 'Try it' }).click();
  await expect(find.locator('a:visible')).toHaveAttribute(
    'href',
    '/reliquary-tc/#sample-vault-search',
  );
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
test('release enrollment stays closed outside the production origin', async ({ request }) => {
  const result = await request.get('/subscription?project=audio-forge');
  expect(result.status()).toBe(503);
  expect(result.headers()['cache-control']).toContain('no-store');
  expect(result.headers()['referrer-policy']).toBe('strict-origin');
  expect(result.headers()['content-security-policy']).toContain("form-action 'self'");
  expect(await result.text()).not.toContain('<form');
});
test('task order requires both reviews and tests', async ({ page }) => {
  await page.goto('/deepmind-math-ds/');
  const tasks = page.locator('.tasks');
  for (const label of ['Draft', 'Review', 'Test', 'Publish'])
    await tasks.getByRole('button', { name: label, exact: true }).click();
  await expect(tasks.getByRole('status')).toContainText('Valid order');
});
test('the finder links to the existing inline examples for both held builds', async ({ page }) => {
  await page.goto('/projects/#finder');
  const find = page.locator('#finder');
  for (const [slug, id] of [
    ['reliquary-tc', 'sample-vault-search'],
    ['audio-forge', 'demo'],
  ] as const) {
    await find.locator('select').selectOption(slug);
    await find.getByRole('button', { name: 'Try it' }).click();
    await find.locator('a:visible').click();
    await expect(page.locator('#' + id)).toBeVisible();
    await expect(page.locator('a[href="/' + slug + '/try/"]')).toHaveCount(0);
    await page.goto('/projects/#finder');
  }
});
