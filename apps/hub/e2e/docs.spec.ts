import { expect, test } from '@playwright/test';

const docs = 'https://docs.the40thieves.dev/reliquary-tc';

test('old documentation URLs redirect to Mintlify with paths and queries intact', async ({
  request,
}) => {
  for (const suffix of ['', '/', '/getting-started/install?from=legacy']) {
    const response = await request.get('/reliquary-tc/docs' + suffix, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(response.headers().location).toBe(docs + (suffix === '/' ? '' : suffix));
  }
});

test('project guides and keyboard search lead to published HTML pages', async ({ page }) => {
  await page.goto('/reliquary-tc/');
  const guides = page.getByRole('navigation', { name: 'Documentation' });
  for (const path of [
    'getting-started/install',
    'tools/tool-catalog',
    'configuration/config-reference',
  ]) {
    await expect(guides.locator('a[href="' + docs + '/' + path + '"]')).toBeVisible();
  }
  const destination = docs + '/tools/reference/search_text';
  await page.route(destination, (route) => route.fulfill({ body: 'Tool reference' }));
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox');
  await search.fill('search_text');
  await expect(page.getByRole('option').first()).toContainText('search_text');
  await search.press('Enter');
  await expect(page).toHaveURL(destination);
});
