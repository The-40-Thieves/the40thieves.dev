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
      const download = page.waitForEvent('download');
      await frame.getByRole('link', { name: 'Save WAV' }).click();
      const wav = await download;
      expect(wav.suggestedFilename()).toBe('master.wav');
      expect(await wav.failure()).toBeNull();
      await frame.locator('input').setInputFiles(await wav.path());
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText('Ready · 30.0 s', { timeout: 20000 });
      await frame.locator('input').setInputFiles('tests/fixtures/sanity.json');
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText('Unable to master');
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
test('recover an interrupted synthetic job and reuse the verified processor', async ({ page }) => {
  const url = 'http://127.0.0.1:8968/audio-forge/';
  await page.setViewportSize({ width: 390, height: 830 });
  let loads = 0;
  let resume!: () => void;
  const paused = new Promise<void>((resolve) => {
    resume = resolve;
  });
  let discard!: () => void;
  const discarded = new Promise<void>((resolve) => {
    discard = resolve;
  });
  await page.route('**/forge_browser.wasm', async (route) => {
    if (++loads === 1) {
      resume();
      await discarded;
      return route.abort();
    } else if (loads === 2) {
      await route.abort();
    } else await route.continue();
  });
  await page.goto(url);
  await page.locator('select').selectOption('-20');
  await page.locator('button').click();
  await paused;
  await page.reload();
  discard();
  await expect(page.locator('output')).toContainText('Target restored');
  await expect(page.locator('select')).toHaveValue('-20');
  await page.locator('button').click();
  await expect(page.locator('output')).toContainText('Unable');
  await page.locator('button').click();
  await expect(page.locator('output')).toContainText('Ready', { timeout: 15000 });
  await page.reload();
  await page.locator('button').click();
  await expect(page.locator('output')).toContainText('Ready', { timeout: 15000 });
  expect(loads).toBe(3);
});

test('compare matching scores only and keep static reports', async ({ page }) => {
  for (const slug of ['alexandria-mcp', 'reliquary-tc']) {
    await page.goto('/' + slug + '/benchmarks/');
    await page.locator('.lens summary').click();
    const panel = page.locator('.reading-panel:visible');
    await expect(panel).toContainText('No second measurement');
    await expect(panel).not.toContainText('percentage points');
    if (slug === 'alexandria-mcp') await expect(panel).toContainText('different list lengths');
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
