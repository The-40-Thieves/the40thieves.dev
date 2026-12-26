import { test, expect } from '@playwright/test';

test('the project map is optional, keyboard accessible and links to the matching Tool Atlas server', async ({
  page,
}) => {
  await page.goto('/projects/');
  const map = page.locator('#project-map');
  const header = map.locator(':scope > summary');
  await expect(map.locator('.chart')).toBeHidden();
  await header.press('Enter');
  const link = map.locator('a[href="/tools/#server-agent-graph"]');
  const count = await link.innerText();
  await link.click();
  await expect(page).toHaveURL(/\/tools\/#server-agent-graph$/);
  const server = page.locator('#server-agent-graph');
  await expect(server).toBeInViewport();
  await expect(server.locator('.ta-count')).toHaveText(count.split('↗')[0].trim());
  await server.click();
  await expect(server).toHaveAttribute('aria-expanded', 'true');
});

test('the complete map remains usable without scripting across phone and desktop layouts', async ({
  browser,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, reducedMotion: 'reduce' });
  await page.goto('/projects/');
  const map = page.locator('#project-map');
  await map.locator(':scope > summary').click();
  const entries = await page
    .locator('.repositories .project-link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
  const shown = await map
    .locator('.origin,.project')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
  expect([...new Set(shown)].sort()).toEqual(entries.sort());
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(map.locator('.project').first()).toBeVisible();
  }
  await map.locator('a[href="/tools/#server-agent-graph"]').click();
  const server = page.locator('details#server-agent-graph');
  await expect(server).toBeInViewport();
  await server.locator('summary').click();
  await expect(server.locator('a[href="/agent-graph/"]')).toBeVisible();
  await page.close();
});
