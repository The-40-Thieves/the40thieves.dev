import { expect, test } from '@playwright/test';
test('the mobile directory stays in place while controls load', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 });
  // Older browsers can load these modules without a native inert property.
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'inert');
  });
  const scripts = Promise.withResolvers<undefined>();
  await page.route('**/_astro/*.js', async (route) => {
    await scripts.promise;
    await route.continue();
  });
  const list = page.locator('.repositories');
  const top = () => list.evaluate((el) => el.getBoundingClientRect().top);
  let before: number;
  try {
    await page.goto('/projects/', { waitUntil: 'commit' });
    await expect(list).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await expect(page.locator('#finder')).toBeHidden();
    await expect(page.locator('#guide-open')).toBeHidden();
    before = await top();
  } finally {
    scripts.resolve(undefined);
  }
  for (const control of ['#filter-label', '#guide-open', '#order', '#finder'])
    await expect(page.locator(control)).toBeVisible();
  expect(Math.abs((await top()) - before)).toBeLessThan(1);
});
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
test('source-only projects link to code and switching projects restores the guide', async ({
  page,
}) => {
  const source = 'https://github.com/The-40-Thieves/morgiana/tree/main/src';
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/projects/#finder');
  const find = page.locator('#finder');
  await find.locator('select').selectOption('morgiana');
  await find.getByRole('button', { name: 'Source' }).click();
  await expect(find.getByRole('link', { name: /Browse the source/ })).toHaveAttribute(
    'href',
    source,
  );
  await expect(page.locator('#project-morgiana .links a', { hasText: 'Source' })).toHaveAttribute(
    'href',
    source,
  );
  await expect(page.locator('a[href$="/morgiana#readme"]')).toHaveCount(0);
  await find.locator('select').selectOption('specter');
  await expect(find.getByRole('button', { name: 'Guide' })).toHaveAttribute('aria-pressed', 'true');
  await expect(find.locator('a:visible')).toHaveAttribute(
    'href',
    'https://github.com/The-40-Thieves/specter#quick-start',
  );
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
