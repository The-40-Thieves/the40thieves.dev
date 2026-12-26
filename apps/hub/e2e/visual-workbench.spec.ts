import { test, expect } from '@playwright/test';
for (const slug of ['audio-forge', 'reliquary-tc']) {
  test('private playground in ' + slug, async ({ page, baseURL }) => {
    const hub = 'https://the40thieves.dev',
      box = 'https://sandbox.the40thieves.dev';
    const sent: string[] = [];
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      const base =
        url.origin === hub ? baseURL : url.origin === box ? 'http://127.0.0.1:8968' : null;
      if (!base) return route.abort();
      if (route.request().method() !== 'GET') sent.push(url.pathname);
      return route.fulfill({
        response: await route.fetch({ url: base + url.pathname + url.search, maxRedirects: 0 }),
      });
    });
    await page.goto(hub + '/' + slug + '/');
    await expect(page.locator('.lab iframe')).toHaveCount(0);
    await page.locator('.lab summary').click();
    const frame = page.frameLocator('.lab iframe');
    await expect(frame.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('#theme-toggle').click();
    await expect(frame.locator('html')).toHaveAttribute('data-theme', 'light');
    if (slug === 'audio-forge') {
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText('Ready · 30.0 s', { timeout: 20000 });
      await expect(frame.locator('audio')).toHaveAttribute('src', /^blob:/);
    } else {
      await expect(frame.locator('output')).toContainText('of 40 results');
      await frame.locator('input').fill('noSuchToken');
      await expect(frame.locator('output')).toHaveText('No matching notes');
    }
    await page.locator('.lab summary').click();
    await expect(page.locator('.lab iframe')).toHaveCount(0);
    expect(sent).toEqual([]);
  });
}
test('compare matching scores only and keep static reports', async ({ page }) => {
  for (const slug of ['alexandria-mcp', 'reliquary-tc']) {
    await page.goto('/' + slug + '/benchmarks/');
    await page.locator('.lens summary').click();
    const panel = page.locator('.reading-panel:visible');
    await expect(panel).toContainText(
      slug === 'alexandria-mcp' ? '2.8 percentage points' : 'No second measurement',
    );
    await page.locator('.lens input').last().check();
    await expect(panel).toContainText('No second measurement');
  }
});
test('interactive design examples and URL restoration', async ({ page }) => {
  await page.goto('/design/library/');
  const study = page.locator('details.study');
  await study.locator('summary').click();
  await study.locator('select').selectOption({ label: 'Video cut' });
  await study.locator('input').fill('75');
  await expect(study.locator('[role=status]')).toContainText('frame 9');
  const query = page.locator('#library-search input');
  await query.fill('unmatched-xyzz');
  await expect(page.locator('#library-search output')).toContainText('No matches');
  await page.goBack();
  await expect(query).toHaveValue('');
});
