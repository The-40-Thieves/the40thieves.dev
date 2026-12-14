import { expect, test } from '@playwright/test';

test('keyboard search opens on demand and navigates to a project', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    requests.push(new URL(request.url()).pathname);
  });
  await page.goto('/');
  expect(requests).not.toContain('/search.json');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Search the site' });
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
  await page.getByRole('combobox', { name: 'Search the site' }).fill('Lucide');
  await page
    .getByRole('option', { name: /Lucide/ })
    .first()
    .click();
  await expect(page.getByRole('searchbox')).toHaveValue(/Lucide/i);
  await expect(page.getByRole('link', { name: /Lucide/i }).first()).toBeVisible();
});
test('the dial advances only on matches and the graph follows the last search', async ({
  page,
}) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  await page.goto('/');
  const query = page.getByRole('combobox', { name: 'Sample search term' });
  const ticks = page.locator('.dial .ticks');
  await query.selectOption('pour over');
  await expect(ticks).toHaveAttribute('style', /rotate\(9deg\)/);
  await query.selectOption('cold brew');
  await expect(ticks).toHaveAttribute('style', /rotate\(9deg\)/);
  await query.selectOption('French press');
  await expect(ticks).toHaveAttribute('style', /rotate\(18deg\)/);
  await page.getByText('Graph', { exact: true }).click();
  await expect(page.locator('.branch.matched')).toHaveAttribute('data-term', 'french press');
  await page.getByText('Recall', { exact: true }).click();
  await expect(ticks).toHaveAttribute('style', /rotate\(18deg\)/);
  expect(violations).toEqual([]);
});

test('file history tabs stay disabled until the preview is interactive', async ({ page }) => {
  let resume!: () => void;
  const paused = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/_astro/AgentHistory.*.js', async (route) => {
    await paused;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText('Preview file history').click();
  const theme = page.getByRole('tab', { name: 'theme.css' });
  try {
    await expect(theme).toBeDisabled();
  } finally {
    resume();
  }
  await expect(theme).toBeEnabled();
  await theme.click();
  await expect(page.getByText(/Improved contrast/)).toBeVisible();
});

test('keyboard handoffs keep focus on the moving card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByText('Preview the task board').press('Enter');
  const start = page.getByRole('button', { name: 'Start Add vault search' });
  await expect(start).toBeEnabled();
  await start.press('Enter');
  const complete = page.getByRole('button', { name: 'Complete Add vault search' });
  await expect(complete).toBeFocused();
  await complete.press('Enter');
  await expect(page.locator('.board-preview :focus')).toContainText('Add vault search');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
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
