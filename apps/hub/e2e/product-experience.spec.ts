import { expect, test } from '@playwright/test';

test('keyboard search opens on demand and navigates to a project', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    requests.push(new URL(request.url()).pathname);
  });
  await page.goto('/');
  expect(requests).not.toContain('/search.json');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox');
  await expect(search).toBeFocused();
  await search.fill('agent');
  await expect(page.getByRole('option').first()).toContainText('Agent Graph');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/agent-graph\/$/);
  await page.getByRole('tab', { name: 'theme.css' }).click();
  await expect(page.getByText(/Improved contrast/)).toBeVisible();
  await page.getByRole('button', { name: 'Search site' }).click();
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Search site' })).toBeFocused();
});

test('mobile resource search filters the design library', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Search site' }).click();
  await page.getByRole('combobox').fill('Lucide');
  await page
    .getByRole('option', { name: /Lucide/ })
    .first()
    .click();
  await expect(page.getByRole('searchbox')).toHaveValue(/Lucide/i);
  await expect(page.getByRole('link', { name: /Lucide/i }).first()).toBeVisible();
});
test('interactive vault supports keyboard exploration and reopening', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text()))
      errors.push(msg.text());
  });
  await page.goto('/reliquary-tc/');
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.getByRole('button', { name: 'Explore graph' }).click();
    const viewer = page.getByRole('dialog', { name: 'Explore sample vault' });
    await expect(viewer.locator('canvas').first()).toBeVisible();
    await viewer.getByRole('combobox').selectOption({ label: 'Tea Brewing Methods' });
    await expect(viewer.getByText(/Connected to/)).toContainText('Green tea');
    await viewer.getByRole('button', { name: 'Zoom in' }).click();
    await viewer.getByRole('button', { name: 'Fit' }).click();
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
  }
  expect(errors).toEqual([]);
});
test('Caravanserai preview moves and resets a sample task', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Preview the task board').click();
  await page.getByRole('button', { name: 'Start Add vault search' }).click();
  await page.getByRole('button', { name: 'Complete Add vault search' }).click();
  await expect(page.getByText(/Codex completed/)).toBeVisible();
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByRole('button', { name: 'Start Add vault search' })).toBeVisible();
});
