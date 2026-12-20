import { expect, test } from '@playwright/test';

test('map points match catalog order and open an inspectable revision even after filtering', async ({
  page,
}) => {
  await page.goto('/');
  const points = page.locator('.pin');
  const slugs = await page
    .locator('[data-project]')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-project') ?? ''));
  expect(await points.evaluateAll((links) => links.map((a) => a.getAttribute('href')))).toEqual(
    slugs.map((slug) => '#note-' + slug),
  );
  const coordinates = await points.evaluateAll((links) =>
    links.map((a) => a.getBoundingClientRect().x),
  );
  expect(new Set(coordinates).size).toBe(slugs.length);
  await page.locator('#repo-filter').fill('unmatched-project');
  await expect(page.locator('#no-results')).toBeVisible();
  const point = page.locator('.pin[href="#note-agent-graph"]');
  await point.press('Enter');
  const note = page.locator('#note-agent-graph');
  await expect(note.locator('summary')).toBeFocused();
  await expect(note.locator('a[href*="/commit/"]')).toHaveAttribute(
    'href',
    /\/agent-graph\/commit\/[a-f0-9]{40}$/,
  );
  await note.getByRole('button', { name: /02 \/ Edit/ }).click();
  await expect(note.locator('pre')).toContainText('+ pnpm install');
  await note.getByRole('slider').press('ArrowRight');
  await expect(note.locator('output')).toContainText('Session C');
});
test('the small-screen atlas opens a field note in one tap and leaves the project link usable', async ({
  browser,
}) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 375, height: 812 } });
  await page.goto('/');
  await page.locator('.mobile summary.key').tap();
  await page.locator('.mobile a[href="#note-aetheris-rs"]').tap();
  await expect(page.locator('#note-aetheris-rs .links')).toBeVisible();
  await expect(page.locator('.mobile nav[aria-label="Commit Atlas"]')).toBeHidden();
  await page.locator('#project-aetheris-rs > a').tap();
  await expect(page).toHaveURL(/\/aetheris-rs\/$/);
  await page.close();
});
test('field notes and their example remain readable without scripts', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto('/');
  await page.locator('#note-agent-graph summary').click();
  await expect(page.locator('#note-agent-graph pre')).toContainText('+ pnpm install');
  await expect(page.locator('#repo-filter')).toBeHidden();
  await page.close();
});
