import { expect, test } from '@playwright/test';

test('the homepage landscape follows the pointer and rests with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const landscape = page.locator('.dawn .horizon');
  const emblem = page.locator('.dawn h1');
  const intro = page.locator('.welcome p');
  const initial = await intro.boundingBox();
  await expect(landscape).toBeVisible();
  await page.locator('.dawn').hover({ position: { x: 40, y: 160 } });
  await expect(landscape).not.toHaveCSS('transform', 'none');
  await expect(emblem).not.toHaveCSS('transform', 'none');
  expect(await intro.boundingBox()).toEqual(initial);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(landscape).toHaveCSS('transform', 'none');
  await expect(emblem).toHaveCSS('transform', 'none');
  await expect(landscape).toBeVisible();
});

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
  await page.goto('/reliquary-tc/');
  await page.getByText('Recall', { exact: true }).click();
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

test('the ridge traces successful searches and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/reliquary-tc/');
  await page.getByText('Recall', { exact: true }).click();
  const query = page.getByRole('combobox', { name: 'Sample search term' });
  const route = page.locator('.horizon .route');
  await query.selectOption('cold brew');
  await expect(route).toHaveCSS('animation-name', 'none');
  await query.selectOption('pour over');
  await expect(route).not.toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await query.selectOption('French press');
  await expect(route).toHaveCSS('animation-name', 'none');
});

test('the dial responds to movement and opens the vault without changing the sample', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/reliquary-tc/');
  const dial = page.getByRole('button', { name: /Open vault/ });
  await dial.hover({ position: { x: 90, y: 100 } });
  await expect(page.locator('.bearing')).toHaveCSS('opacity', '1');
  await expect(page.locator('.near')).not.toHaveCSS('transform', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.bearing')).toHaveCSS('opacity', '0');
  await expect(page.locator('.near')).toHaveCSS('transform', 'none');
  await dial.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Explore sample vault' });
  await expect(viewer.getByText(/Connected to/)).toContainText('Pour over');
  await page.keyboard.press('Escape');
  await expect(dial).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Graph' })).toBeChecked();
});

test('the preview opens the selected topic and restores keyboard focus', async ({ page }) => {
  await page.goto('/reliquary-tc/');
  const tea = page.getByRole('button', { name: 'Explore Tea Brewing Methods' });
  await tea.press('Space');
  const viewer = page.getByRole('dialog', { name: 'Explore sample vault' });
  await expect(viewer.getByText(/Connected to/)).toContainText('Green tea');
  await viewer.getByRole('button', { name: 'Close' }).click();
  await expect(tea).toBeFocused();
  await page.getByRole('button', { name: 'Explore Pour over' }).click();
  await expect(viewer.getByText(/Connected to/)).toContainText('Mentioned in Coffee');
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
  await page.goto('/agent-graph/', { waitUntil: 'domcontentloaded' });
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
  await page.goto('/caravanserai/#demo');
  const start = page.getByRole('button', { name: 'Start Add vault search' });
  await expect(start).toBeEnabled();
  await start.press('Enter');
  const complete = page.getByRole('button', { name: 'Complete Add vault search' });
  await expect(complete).toBeFocused();
  await complete.press('Enter');
  await expect(page.locator('#demo :focus')).toContainText('Add vault search');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('Reliquary keeps a recalled term across views and opens the right install instructions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/reliquary-tc/');
  const hero = page.locator('.hero');
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText('Reliquary-TC');
  await expect(hero.getByRole('link', { name: 'Documentation' })).toHaveAttribute(
    'href',
    'https://docs.the40thieves.dev/reliquary-tc',
  );
  await expect(hero.getByRole('radio', { name: 'Graph' })).toBeChecked();
  await hero.getByText('Recall', { exact: true }).click();
  const query = hero.getByRole('combobox', { name: 'Sample search term' });
  await query.selectOption('cold brew');
  await expect(hero.getByText('No match in this sample')).toBeVisible();
  await query.selectOption('pour over');
  await expect(hero.locator('[data-search]')).toHaveText('search_text("pour over")');
  await hero.getByRole('button', { name: 'View saved note' }).click();
  await expect(hero.locator('.note mark')).toHaveText('Pour over');
  await page.keyboard.press('ArrowLeft');
  await expect(hero.locator('.branch.matched')).toHaveAttribute('data-term', 'pour over');
  await expect(hero.locator('.branch.matched')).toBeVisible();

  await hero.getByRole('link', { name: 'Install Reliquary' }).click();
  await expect(page.locator('#install')).toBeInViewport();
  for (const name of ['Shell', 'Claude Code', 'Cursor', 'VS Code']) {
    await page.getByRole('tab', { name, exact: true }).click();
    const panel = page.getByRole('tabpanel', { name, exact: true });
    await expect(panel.locator('code')).toContainText('reliquary-tc');
    await expect(panel.getByRole('button', { name: 'Copy' })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  }
});

test('a direct Reliquary install link loads the client tabs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/reliquary-tc/#install');
  await expect(page.locator('#install')).toBeInViewport();
  await expect(page.getByRole('tab', { name: 'Shell' })).toBeVisible();
  await expect(page.locator('#install-shell')).toHaveText('npx reliquary-tc /path/to/vault');
});

test.describe('static Reliquary instructions', () => {
  test.use({ javaScriptEnabled: false });

  test('all four install commands are readable without client scripts', async ({ page }) => {
    await page.goto('/reliquary-tc/#install');
    for (const client of ['shell', 'claude-code', 'cursor', 'vscode']) {
      const command = page.locator('#install-' + client);
      await expect(command).toBeVisible();
      await expect(command).toContainText('reliquary-tc');
    }
  });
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
  await page.goto('/caravanserai/#demo');
  await page.getByRole('button', { name: 'Start Add vault search' }).click();
  await page.getByRole('button', { name: 'Complete Add vault search' }).click();
  await expect(page.getByText(/Codex completed/)).toBeVisible();
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByRole('button', { name: 'Start Add vault search' })).toBeVisible();
});

test('task words find projects and preserve exact library names', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search site' }).click();
  const input = page.getByRole('combobox', { name: 'Search the site' });
  await page.getByRole('button', { name: 'File history', exact: true }).click();
  await expect(input).toBeFocused();
  for (const [term, title] of [
    ['file history', 'Agent Graph'],
    ['literature search', 'Alexandria MCP'],
    ['solve equations', 'Codecalc'],
    ['agent-graph', 'Agent Graph'],
    ['share notes', 'Reliquary-TC'],
    ['vault', 'Reliquary-TC'],
    ['Vaul', 'Vaul'],
    ['try', 'Alexandria playground'],
    ['install reliquary', 'Install reliquary-tc'],
  ]) {
    await input.fill(term);
    await expect(page.locator('[cmdk-item]').first()).toContainText(title);
  }
});

test('the developer sample carries a decision into the graph', async ({ page }) => {
  await page.goto('/');
  await page.locator('#project-reliquary-tc > a').click();
  await page.getByRole('link', { name: 'Try the vault search example' }).click();
  await expect(page.locator('.branch.matched')).toHaveAttribute('data-term', 'vault search');
  await page.getByRole('button', { name: 'Explore graph' }).click();
  await expect(page.locator('#topic-detail')).toContainText('Search design');
});

test('creative stack links restore the filter and include model names', async ({ page }) => {
  await page.goto('/design/library/?stack=video');
  await expect(page.getByText(/Last licence review \d{4}-\d{2}-\d{2}/)).toBeVisible();
  const stack = page.getByRole('combobox', { name: 'Stack', exact: true });
  await expect(stack).toHaveValue('video');
  await page.getByRole('searchbox').fill('Veo 3.1');
  const openArt = page.getByRole('link', { name: 'OpenArt', exact: true });
  await expect(openArt).toBeVisible();
  const resource = page.locator('li[data-use]').filter({ has: openArt });
  await expect(resource).toHaveAttribute('data-use', 'conditions');
  await expect(resource).toContainText('Plus or above');
  await expect(resource.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
  await expect(resource.getByRole('link', { name: 'terms read' })).toHaveAttribute(
    'href',
    'https://openart.ai/terms/',
  );
  await stack.selectOption('color');
  await expect(openArt).toBeHidden();
  await page.getByRole('searchbox').clear();
  await expect(page.getByRole('link', { name: 'Flexoki', exact: true })).toBeVisible();
  await stack.selectOption('design');
  await page.getByRole('searchbox').fill('blender-mcp');
  await expect(page.locator('li[data-use]:visible')).toHaveCount(1);
  await expect(page.locator('li[data-use]:visible')).toContainText('GPL-3.0-or-later');
  await page.getByRole('searchbox').fill('Godly');
  await expect(page.getByRole('link', { name: 'Recent Design', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(stack).toHaveValue('');
  await expect(page).toHaveURL(/\/design\/library\/$/);
});

test('the old Godly hostname still works in both library links and site search', async ({
  page,
}) => {
  await page.goto('/design/library/?q=godly.website');
  const recent = page.getByRole('link', { name: 'Recent Design', exact: true });
  await expect(recent).toBeVisible();
  await page.keyboard.press('Control+k');
  const search = page.locator('[cmdk-input]');
  for (const query of ['Godly', 'godly.website']) {
    await search.fill(query);
    await expect(page.locator('[cmdk-item]').filter({ hasText: 'Recent Design' })).toBeVisible();
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/design\/library\/\?q=Recent%20Design#library-search$/);
  await expect(recent).toBeVisible();
});

test('public filters survive reload and can be removed individually', async ({ page }) => {
  await page.goto('/design/library/');
  const input = page.getByRole('searchbox');
  await input.fill('motion');
  const cat = page.locator('details.category:not([hidden])').first();
  const id = await cat.getAttribute('id');
  const use = await cat.locator('li:not([hidden])').first().getAttribute('data-use');
  if (!id || !use) throw Error('Missing library data');
  await page.getByRole('combobox', { name: 'Category' }).selectOption(id);
  await page.getByRole('combobox', { name: 'Usage' }).selectOption(use);
  const count = await page.locator('output').innerText();
  await page.reload();
  await expect(input).toHaveValue('motion');
  await expect(page.locator('output')).toHaveText(count);
  await expect(page.getByRole('combobox', { name: 'Usage' })).toHaveValue(use);
  await page.getByRole('button', { name: 'Remove filter motion', exact: true }).click();
  await expect(input).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Category' })).toHaveValue(id);
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page).toHaveURL(/\/design\/library\/$/);
});

test('an Alexandria example fills the query without sending it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/alexandria/try/');
  const query = page.getByLabel('Question or keywords');
  await expect(query).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeInViewport();
  await page.getByRole('button', { name: 'Dark matter' }).click();
  await expect(query).toHaveValue('Dark matter');
  await expect(query).toBeFocused();
  await expect(page.locator('#results-heading')).toHaveCount(0);
  await expect(page.getByLabel('Anthropic API key')).toBeHidden();
});

test('the saved decision links to the file history and the matching board task', async ({
  page,
}) => {
  await page.goto('/projects/');
  await page.locator('#project-reliquary-tc > a').click();
  await page.getByRole('link', { name: 'Try the vault search example' }).click();
  await page.getByRole('link', { name: 'Trace search.ts →', exact: true }).click();
  await expect(page).toHaveURL(/\/agent-graph\/#demo$/);
  await expect(page.getByText('Added prefix matching to vault search.')).toBeVisible();
  await page.getByRole('link', { name: /Finish the task in Caravanserai/ }).click();
  await expect(page).toHaveURL(/\/caravanserai\/#demo$/);
  await page.getByRole('button', { name: 'Start Add vault search' }).click();
  await page.getByRole('button', { name: 'Complete Add vault search' }).click();
  await page.getByRole('link', { name: /Return to the saved decision/ }).click();
  await expect(page).toHaveURL(/\/reliquary-tc\/#sample-vault-search$/);
  await expect(page.locator('#sample-vault .name')).toHaveText('Project notes');
});

for (const [width, height] of [
  [280, 180],
  [280, 220],
  [320, 140],
  [320, 180],
  [568, 320],
  [844, 390],
  [390, 844],
] as const) {
  test(`search keeps controls and the selected match in view at ${String(width)}x${String(height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const toggle = page.locator('#search-toggle');
    await toggle.click();
    const input = page.getByRole('combobox', { name: 'Search the site' });
    await expect(input).toBeFocused();
    const dialog = page.locator('#search-dialog');
    const options = dialog.getByRole('option');
    const selected = dialog.getByRole('option', { selected: true });
    const close = dialog.getByRole('button', { name: 'Close' });
    if (width === 320) {
      await close.evaluate((button) => {
        button.style.fontSize = '28px';
      });
      const field = dialog.locator('[data-slot="input-group"]');
      const fieldRight = await field.evaluate((el) => el.getBoundingClientRect().right);
      expect(await close.evaluate((el) => el.getBoundingClientRect().left)).toBeGreaterThan(
        fieldRight,
      );
    }
    const checkVisible = async () => {
      for (const item of [selected, input, close]) {
        await expect(item).toBeInViewport({ ratio: 1 });
      }
    };
    for (let i = 0; i < 5; i++) await input.press('ArrowDown');
    await expect(options.nth(5)).toHaveAttribute('aria-selected', 'true');
    await checkVisible();
    for (const query of ['agent', '']) {
      await input.fill(query);
      await expect(options.first()).toHaveAttribute('aria-selected', 'true');
      await checkVisible();
    }
    // Scrolling without changing the selection must not hide the next query's first match.
    await options.last().evaluate((item) => {
      item.scrollIntoView({ block: 'end' });
    });
    await expect(selected).not.toBeInViewport();
    // The positional ArrowDown check below needs a stable list. The two
    // late-guide tests exercise reordering separately by destination URL.
    await input.fill('ag');
    await expect(selected).toContainText('Agent Graph');
    await checkVisible();
    if (height <= 180) {
      const list = dialog.getByRole('listbox');
      expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      const action = dialog.getByRole('link', { name: /Try the demo/ });
      await action.focus();
      await expect(action).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await input.focus();
      await input.press('ArrowDown');
      await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
      await checkVisible();
    }
    if (width === 280) {
      await input.fill('awards 2026');
      const awards = options.filter({ hasText: 'D&AD Impact Awards' });
      await expect(awards).toBeAttached();
      const preview = dialog.getByRole('complementary');
      await dialog.getByRole('button', { name: 'Show selected preview' }).click();
      await expect(preview).toBeFocused();
      await expect(preview).toBeInViewport();
      await input.focus();
      const steps = (await options.allTextContents()).findIndex((text) =>
        text.includes('D&AD Impact Awards'),
      );
      expect(steps).toBeGreaterThan(0);
      for (let i = 0; i < steps; i++) await input.press('ArrowDown');
      await expect(awards).toHaveAttribute('aria-selected', 'true');
      await checkVisible();
      await input.press('ArrowDown');
      await input.press('ArrowUp');
      await expect(awards).toHaveAttribute('aria-selected', 'true');
      await checkVisible();
      const list = dialog.getByRole('listbox');
      const beforeHover = await list.evaluate((el) => el.clientHeight);
      await options.first().hover();
      await expect(options.first()).toHaveAttribute('aria-selected', 'true');
      expect(await list.evaluate((el) => el.clientHeight)).toBe(beforeHover);
      await input.hover();
      expect(await list.evaluate((el) => el.clientHeight)).toBe(beforeHover);
      await awards.hover();
      await expect(awards).toHaveAttribute('aria-selected', 'true');
      await input.hover();
      await expect.poll(() => list.evaluate((el) => el.clientHeight)).toBe(beforeHover);
      await checkVisible();
      await options.first().hover();
      const scrolled = await list.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      });
      expect(scrolled).toBeGreaterThan(0);
      await input.press('Shift');
      expect(await list.evaluate((el) => el.scrollTop)).toBe(scrolled);
      await input.fill('safeguard fairness');
      await expect(selected).toContainText('D&AD Impact Awards');
      await checkVisible();
    }
    if (width === 568) {
      await input.fill('tool');
      const list = dialog.getByRole('listbox');
      await expect(options.nth(5)).toBeAttached();
      await expect
        .poll(() =>
          list.evaluate((el) => {
            const body = el.closest('.search-body');
            if (!body) throw new Error('Missing search results container');
            return body.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
          }),
        )
        .toBeGreaterThanOrEqual(44);
      await expect(dialog.getByRole('complementary')).toBeInViewport();
      await checkVisible();
    }
    if (height <= 240) {
      await input.fill('zznomatch');
      await expect(dialog.getByRole('status')).toContainText('No results');
      await expect(dialog.getByRole('status')).toBeInViewport({ ratio: 1 });
    }
    await close.click();
    await expect(toggle).toBeFocused();
  });
}

for (const scenario of [
  'normal',
  'wrapped',
  'wrapped-up',
  'wrapped-first',
  'flush',
  'middle',
  'partial',
  'full',
]) {
  const wrapped = scenario.startsWith('wrapped') || scenario === 'middle' || scenario === 'flush';
  test(
    scenario === 'normal' || scenario.startsWith('wrapped')
      ? 'late guides keep the selected destination visible — ' + scenario
      : 'late guides respect a manual scroll away from selection — ' + scenario,
    async ({ page }) => {
      const href = 'https://docs.the40thieves.dev/agent-graph';
      await page.route('**/search.json', (route) =>
        route.fulfill({
          json: [
            { title: 'Agent Graph', slug: 'agent-graph', href: '/agent-graph/', kind: 'Project' },
            {
              title: scenario === 'wrapped-first' ? 'Other' : 'Tool',
              href: '/tool/',
              kind: 'Setup',
            },
            {
              title: wrapped
                ? 'Tool VeryLongReferenceNameForANarrowWindowWithMultipleLinesOfTextAndAnUnbrokenIdentifier'
                : 'Tool reference',
              href,
              kind: 'Docs',
            },
            ...Array.from({ length: 8 }, (_, i) => ({
              title: 'Tool installation example number ' + String(i),
              kind: 'Setup',
              href: '/example/' + String(i),
            })),
          ],
        }),
      );
      await page.route('**/guide-passages/_directory.json', (route) =>
        route.fulfill({ json: [{ slug: 'agent-graph', terms: 'tool' }] }),
      );
      let release!: () => void;
      const waiting = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route('**/guide-passages/agent-graph.json', async (route) => {
        await waiting;
        await route.fulfill({
          json: [
            {
              id: 'agent-graph',
              href,
              title: 'How the tool works',
              revision: 'a'.repeat(64),
              passages: [{ heading: 'How the tool works', text: 'Tool details.' }],
            },
          ],
        });
      });
      await page.setViewportSize({ width: 320, height: 132 });
      await page.goto('/');
      await page.locator('#search-toggle').click();
      const dialog = page.locator('#search-dialog');
      const input = dialog.getByRole('combobox');
      const selected = dialog.getByRole('option', { selected: true });
      try {
        await input.fill('tool');
        const index = scenario === 'wrapped-first' ? 0 : 1;
        await expect(dialog.getByRole('option').nth(index)).toHaveAttribute('data-value', href);
        if (scenario !== 'partial' && index === 1) {
          await input.press('ArrowDown');
          await expect(selected).toHaveAttribute('data-value', href);
        }
        if (scenario === 'wrapped-up' || scenario === 'wrapped-first') {
          await input.press('ArrowDown');
          await input.press('ArrowUp');
          await expect(selected).toHaveAttribute('data-value', href);
        }
        if (scenario === 'wrapped-first') {
          // At the beginning of both scrollers the first item is flush
          // with the viewport. There is no room for scroll padding.
          await dialog.locator('.search-body').evaluate((body) => {
            body.scrollTop = 0;
          });
          await expect(dialog.locator('[cmdk-list]')).toHaveJSProperty('scrollTop', 0);
        }
        if (wrapped) {
          await expect(selected).toBeInViewport();
          await expect(selected).not.toBeInViewport({ ratio: 1 });
        } else await expect(selected).toBeInViewport({ ratio: 1 });
        if (scenario === 'flush') {
          await selected.evaluate((row) => {
            const body = row.closest('.search-body');
            if (!body) throw new Error('Missing search body');
            body.scrollTop +=
              row.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
          });
          await expect(selected).toBeInViewport();
        } else if (scenario === 'middle') {
          await dialog.locator('.search-body').evaluate((body) => {
            body.scrollTop = 20;
          });
          await expect(dialog.locator('.search-body')).toHaveJSProperty('scrollTop', 20);
          await expect(selected).toBeInViewport();
        } else if (scenario === 'partial') {
          await dialog.locator('[cmdk-list]').evaluate((list) => {
            list.scrollBy(0, 18);
          });
          await expect(selected).toBeInViewport();
          await expect(selected).not.toBeInViewport({ ratio: 1 });
        } else if (scenario === 'full') {
          await dialog
            .getByRole('option')
            .last()
            .evaluate((el) => {
              el.scrollIntoView({ block: 'end' });
            });
          await expect(selected).not.toBeInViewport();
        }
      } finally {
        release();
      }
      await expect(dialog.getByRole('option', { name: /How the tool works/ })).toHaveAttribute(
        'data-value',
        href,
      );
      await expect(selected).toHaveAttribute(
        'data-value',
        scenario === 'partial' ? '/tool/' : href,
      );
      await expect(input).toBeFocused();
      if (scenario === 'partial') {
        await expect(selected).toBeInViewport();
        await expect(selected).not.toBeInViewport({ ratio: 1 });
      } else if (scenario === 'full' || scenario === 'middle' || scenario === 'flush')
        await expect(selected).not.toBeInViewport();
      else await expect(selected).toBeInViewport({ ratio: 1 });
    },
  );
}

test('a late guide that displaces the last selection reveals the fallback', async ({ page }) => {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/guide-passages/_directory.json', (route) =>
    route.fulfill({ json: [{ slug: 'agent-graph', terms: 'tool' }] }),
  );
  await page.route('**/guide-passages/agent-graph.json', async (route) => {
    await waiting;
    await route.fulfill({
      json: [
        {
          id: 'agent-graph/file-history',
          href: 'https://docs.the40thieves.dev/agent-graph/file-history',
          title: 'Late tool guide',
          revision: 'a'.repeat(64),
          passages: [{ heading: 'Tool history', text: 'Use the tool to trace a file.' }],
        },
      ],
    });
  });
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/');
  await page.locator('#search-toggle').click();
  const dialog = page.locator('#search-dialog');
  const input = dialog.getByRole('combobox');
  const options = dialog.getByRole('option');
  try {
    await input.fill('tool');
    await expect(options).toHaveCount(15);
    await input.press('ArrowUp');
    await expect(options.last()).toHaveAttribute('aria-selected', 'true');
    await expect(options.last()).toBeInViewport();
    await dialog.getByRole('button', { name: 'Show selected preview' }).click();
    await expect(dialog.getByRole('complementary')).toBeFocused();
  } finally {
    release();
  }
  await expect(options.nth(3)).toContainText('Late tool guide');
  await expect(input).toBeFocused();
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await expect(options.first()).toBeInViewport({ ratio: 1 });
});

test('compact preview keeps the search shortcut on both the panel and its link', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/');
  const toggle = page.locator('#search-toggle');
  const dialog = page.locator('#search-dialog');
  for (const shortcut of ['Control+k', 'Meta+k']) {
    await toggle.click();
    await dialog.getByRole('combobox').fill('agent');
    await dialog.getByRole('button', { name: 'Show selected preview' }).click();
    const preview = dialog.getByRole('complementary');
    await expect(preview).toBeFocused();
    if (shortcut === 'Meta+k') await preview.getByRole('link', { name: /Try the demo/ }).focus();
    await page.keyboard.press(shortcut);
    await expect(dialog).toBeHidden();
    await expect(toggle).toBeFocused();
  }
});

test('compact preview scroll keys preserve selection and Enter follows its action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/');
  await page.locator('#search-toggle').click();
  const dialog = page.locator('#search-dialog');
  await dialog.getByRole('combobox').fill('agent');
  await dialog.getByRole('button', { name: 'Show selected preview' }).click();
  const preview = dialog.getByRole('complementary');
  await expect(preview).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await preview.getByRole('link', { name: /Try the demo/ }).press('Enter');
  await expect(page).toHaveURL(/\/agent-graph\/#demo$/);
});

test('search presents a useful destination preview and only remembers public paths', async ({
  page,
}) => {
  await page.goto('/agent-graph/?q=private#demo');
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox', { name: 'Search the site' });
  await expect(page.getByRole('option').first()).toContainText('Agent Graph');
  await expect(page.getByRole('option').first()).toContainText('Recent');
  await input.fill('reliquary');
  const preview = page.getByRole('complementary', { name: 'Selected destination' });
  await expect(preview).toContainText('Reliquary-TC');
  await expect(preview.getByRole('link', { name: /Install/ })).toHaveAttribute(
    'href',
    '/reliquary-tc/#install',
  );
  await input.fill('not-a-real-item-80825');
  await expect(preview).toHaveCount(0);
  await input.fill('file history');
  await preview.getByRole('link', { name: /Try the demo/ }).click();
  await expect(page).toHaveURL(/\/agent-graph\/#demo$/);
  expect(await page.evaluate(() => localStorage.getItem('the40thieves.recent'))).toBe(
    '/agent-graph/',
  );
});

test('project search works before the full index arrives and keeps keyboard focus', async ({
  page,
}) => {
  let resume!: () => void;
  const waiting = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/search.json', async (route) => {
    await waiting;
    await route.continue();
  });
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const search = page.locator('#early-search');
  const link = page.locator('.fast-projects a:visible');
  try {
    await expect(search).toBeFocused();
    const catalog = (await (await page.request.get('/manifest.json')).json()) as {
      projects: { page: string | null }[];
    };
    await expect(link).toHaveCount(catalog.projects.filter((project) => project.page).length);
    await search.fill('agent-graph');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', '/agent-graph/');
    await search.press('Tab');
    await expect(link).toBeFocused();
  } finally {
    resume();
  }
  const full = page.getByRole('button', { name: 'Use full search' });
  await expect(full).toBeVisible();
  await expect(link).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(full).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[cmdk-input]')).toHaveValue('agent-graph');
  await expect(page.locator('[cmdk-input]')).toBeFocused();
});

test.describe('search handoff with a slow catalog', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  for (const key of [
    'Enter',
    'ArrowDown',
    'composition',
    'scroll during composition',
    'virtual click during composition',
    'virtual click after blur',
    'focus Close after activation',
    'press Close without focus',
    'Use full search',
  ] as const) {
    test('resumes search after browsing with ' + key, async ({ page }) => {
      const afterBlur =
        key === 'virtual click after blur' || key === 'focus Close after activation';
      const controlTime =
        afterBlur ||
        key === 'press Close without focus' ||
        key === 'scroll during composition' ||
        key === 'Use full search';
      if (controlTime) await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
      let resume!: () => void;
      const waiting = new Promise<void>((resolve) => {
        resume = resolve;
      });
      await page.route('**/search.json', async (route) => {
        await waiting;
        await route.continue();
      });
      await page.goto('/');
      await page.keyboard.press('Control+k');
      const field = page.locator('#early-search');
      const session = await page.context().newCDPSession(page);
      if (controlTime) await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
      const list = page.locator('.fast-projects');
      const startComposition = () =>
        session.send('Input.imeSetComposition', {
          text: key === 'scroll during composition' ? 'a' : 'に',
          selectionStart: 1,
          selectionEnd: 1,
        });
      try {
        if (key === 'scroll during composition') {
          await startComposition();
        } else {
          await field.fill('file history');
        }
        await list.dispatchEvent('pointerdown', { pointerType: 'touch' });
        await list.dispatchEvent('pointercancel', { pointerType: 'touch' });
        await expect(field).toBeFocused();
      } finally {
        resume();
      }
      await expect(page.getByRole('button', { name: 'Use full search' })).toBeVisible();
      const ready = page.locator('[cmdk-input]');
      if (key === 'scroll during composition') {
        const scroll = () =>
          list.evaluate(async (el) => {
            const moved = new Promise<void>((resolve) => {
              el.addEventListener(
                'scroll',
                () => {
                  resolve();
                },
                { once: true },
              );
            });
            el.scrollTop += 10;
            await moved;
          });
        await scroll();
        await session.send('Input.insertText', { text: 'a' });
        await page.clock.runFor(100);
        await scroll();
        await page.clock.runFor(149);
        await expect(list).toHaveJSProperty('scrollTop', 20);
        await expect(ready).toHaveCount(0);
        await page.clock.runFor(1);
        await expect(ready).toHaveValue('a');
      } else if (key === 'Use full search') {
        await page.getByRole('button', { name: key }).press('Enter');
        await expect(ready).toHaveValue('file history');
        await page.clock.runFor(200);
        await expect(ready).toHaveValue('file history');
      } else if (key === 'press Close without focus') {
        await field.selectText();
        await startComposition();
        await page.getByRole('button', { name: 'Use full search' }).dispatchEvent('click');
        const close = page.locator('#search-dialog [data-close]');
        const point = await close.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        });
        await close.dispatchEvent('pointerdown', { pointerType: 'mouse' });
        await field.evaluate((el) => {
          el.blur();
        });
        await page.clock.runFor(200);
        await expect(close).not.toBeFocused();
        await expect(ready).toHaveCount(0);
        const stillUnderPointer = await close.evaluate(
          (el, { x, y }) => el.contains(document.elementFromPoint(x, y)),
          point,
        );
        expect(stillUnderPointer).toBe(true);
        await close.dispatchEvent('pointerup', { pointerType: 'mouse' });
        await close.dispatchEvent('click');
        await expect(page.locator('#search-dialog')).not.toBeVisible();
        return;
      } else if (afterBlur) {
        await field.selectText();
        await startComposition();
        await field.evaluate((el) => {
          el.blur();
        });
        const full = page.getByRole('button', { name: 'Use full search' });
        await full.dispatchEvent('click');
        await expect(full).not.toBeFocused();
        await expect(field).not.toBeFocused();
        const close = page.locator('#search-dialog [data-close]');
        if (key === 'focus Close after activation') await close.focus();
        await page.clock.runFor(200);
        if (key === 'focus Close after activation') {
          await expect(close).toBeFocused();
          await expect(ready).toHaveCount(0);
          return;
        }
        await expect(ready).toHaveValue('に');
      } else if (key === 'composition' || key === 'virtual click during composition') {
        await field.selectText();
        await startComposition();
        if (key === 'virtual click during composition') {
          await page.getByRole('button', { name: 'Use full search' }).dispatchEvent('click');
        }
        await expect(field).toBeFocused();
        await expect(field).toHaveValue('に');
        await expect(ready).toHaveCount(0);
        await session.send('Input.insertText', { text: '日本' });
        await expect(ready).toHaveValue('日本');
      } else {
        await field.press(key);
        await expect(ready).toHaveValue('file history');
        await expect(page.getByRole('option').first()).toContainText('Agent Graph');
      }
      await expect(ready).toBeFocused();
    });
  }
  for (const end of ['pointercancel', 'pointerup', 'delayed tap', 'dialog pan'] as const) {
    test('Close handles ' + end + ' while search loads', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
      if (end === 'dialog pan') await page.setViewportSize({ width: 390, height: 320 });
      await page.route('**/search.json', async (route) => {
        await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
        await page.locator('#early-search').fill('agent');
        await page.locator('#search-dialog [data-close]').dispatchEvent('pointerdown', {
          pointerId: 7,
          pointerType: 'touch',
          button: 0,
        });
        await route.continue();
      });
      await page.goto('/');
      await page.keyboard.press('Control+k');
      const field = page.locator('#early-search');
      await expect(page.getByRole('button', { name: 'Use full search' })).toBeVisible();
      await expect(field).toBeFocused();
      await expect(field).toHaveValue('agent');
      const dialog = page.locator('#search-dialog');
      const touch = { pointerId: 7, pointerType: 'touch' };
      if (end === 'delayed tap') {
        const close = dialog.locator('[data-close]');
        const point = await close.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
        });
        await close.dispatchEvent('pointerup', { ...touch, ...point });
        await page.clock.runFor(350);
        await expect(field).toBeFocused();
        await expect(page.locator('[cmdk-input]')).toHaveCount(0);
        await close.dispatchEvent('click', point);
        await page.clock.runFor(200);
        await expect(dialog).not.toBeVisible();
        return;
      }
      if (end === 'dialog pan') {
        await dialog.dispatchEvent('pointercancel', touch);
        await page.clock.runFor(100);
        await dialog.evaluate(async (el) => {
          const moved = new Promise<void>((resolve) => {
            el.addEventListener(
              'scroll',
              () => {
                resolve();
              },
              { once: true },
            );
          });
          el.scrollTop = 20;
          await moved;
        });
        await page.clock.runFor(149);
        await expect(dialog).toHaveJSProperty('scrollTop', 20);
        await expect(field).toBeFocused();
      } else {
        await dialog.dispatchEvent(end, touch);
      }
      await page.clock.runFor(151);
      await expect(page.locator('[cmdk-input]')).toHaveValue('agent');
      await expect(page.locator('[cmdk-input]')).toBeFocused();
    });
  }

  for (const action of ['focus Close', 'leave an IME composition', 'tap a project'] as const) {
    test('keeps the current action when visitors ' + action, async ({ page }) => {
      let resume!: () => void;
      const waiting = new Promise<void>((resolve) => {
        resume = resolve;
      });
      await page.route('**/search.json', async (route) => {
        await waiting;
        await route.continue();
      });
      await page.goto('/');
      await page.keyboard.press('Control+k');
      const search = page.locator('#early-search');
      const close = page.locator('#search-dialog [data-close]');
      const link = page.locator('.fast-projects a[href="/agent-graph/"]');
      const session = await page.context().newCDPSession(page);
      try {
        await search.fill('agent');
        if (action === 'focus Close') {
          await search.press('Shift+Tab');
          await expect(close).toBeFocused();
        } else if (action === 'leave an IME composition') {
          await search.selectText();
          await session.send('Input.imeSetComposition', {
            text: 'に',
            selectionStart: 1,
            selectionEnd: 1,
          });
          await expect(search).toHaveValue('に');
        } else {
          const box = await link.boundingBox();
          if (!box) throw Error('Project link unavailable');
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
          });
        }
      } finally {
        resume();
      }
      await expect(page.getByRole('button', { name: 'Use full search' })).toBeVisible();
      if (action === 'leave an IME composition') {
        await close.focus();
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  resolve();
                }),
              );
            }),
        );
        await expect(close).toBeFocused();
        await expect(search).toHaveValue('に');
        await close.press('Tab');
        await expect(page.locator('[cmdk-input]')).toBeFocused();
        await expect(page.locator('[cmdk-input]')).toHaveValue('に');
      } else if (action === 'focus Close') {
        await expect(close).toBeFocused();
        await close.press('Tab');
        await expect(page.locator('[cmdk-input]')).toBeFocused();
        await expect(page.locator('[cmdk-input]')).toHaveValue('agent');
      } else {
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await expect(page).toHaveURL(/\/agent-graph\/$/);
      }
    });
  }
});

test('project links survive a 503 and reopening search retries the catalog', async ({ page }) => {
  let requests = 0;
  await page.route('**/search.json', (route) =>
    ++requests === 1 ? route.fulfill({ status: 503 }) : route.continue(),
  );
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await expect(page.locator('#palette-host .initial > [role=status]')).toContainText(
    'Project search only',
  );
  await expect(page.locator('#search-dialog [data-full]')).toBeHidden();
  await page.locator('#early-search').fill('/');
  await expect(page.locator('.fast-projects a:visible')).toHaveCount(0);
  await page.locator('#early-search').fill('zznomatch');
  await expect(page.locator('[data-empty]')).toBeVisible();
  await page.locator('#early-search').fill('reliquary');
  await expect(page.locator('[data-empty]')).toBeHidden();
  await expect(page.locator('.fast-projects a:visible')).toHaveAttribute('href', '/reliquary-tc/');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await expect(page.locator('[cmdk-input]')).toBeFocused();
  await expect(page.locator('[cmdk-input]')).toHaveValue('');
  expect(requests).toBe(2);
  await page.locator('[cmdk-input]').fill('file history');
  await expect(page.getByRole('option').first()).toContainText('Agent Graph');
});

test('reopening an unfiltered mobile project list starts at the first project', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/search.json', (route) => route.fulfill({ status: 503 }));
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const offline = page.getByText(/Close and reopen to retry/);
  await expect(offline).toBeVisible();
  const list = page.locator('.fast-projects');
  const offset = await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop;
  });
  expect(offset).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#search-dialog')).not.toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(offline).toBeVisible();
  await expect(list).toHaveJSProperty('scrollTop', 0);
  await expect(list.getByRole('link').first()).toBeInViewport();
  await expect(page.locator('#early-search')).toBeFocused();
});

test('resetting a scrolled project list does not delay a successful retry', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.setViewportSize({ width: 390, height: 844 });
  let release!: () => void;
  const reset = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route('**/search.json', async (route) => {
    if (++requests === 1) return route.fulfill({ status: 503 });
    await reset;
    await route.continue();
  });
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await expect(page.getByText(/Close and reopen to retry/)).toBeVisible();
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  try {
    await page.locator('.fast-projects').evaluate(async (list) => {
      function moved() {
        return new Promise<void>((resolve) => {
          list.addEventListener(
            'scroll',
            () => {
              resolve();
            },
            { once: true },
          );
        });
      }
      const scrolled = moved();
      list.scrollTop = list.scrollHeight;
      await scrolled;
      const dialog = list.closest('dialog');
      const trigger = document.querySelector<HTMLButtonElement>('#search-toggle');
      if (!dialog || !trigger || !list.scrollTop) throw new Error('List did not scroll');
      const restored = moved();
      dialog.close();
      trigger.click();
      await restored;
    });
  } finally {
    release();
  }
  // No simulated time passes between the reset and the handoff.
  await expect(page.locator('[cmdk-input]')).toBeFocused();
  expect(requests).toBe(2);
});

test('an immediate reopen clears the previous project filter before the queued close event', async ({
  page,
}) => {
  await page.route('**/search.json', (route) => route.fulfill({ status: 503 }));
  await page.goto('/');
  await page.keyboard.press('Control+k');
  await expect(page.getByText(/Close and reopen to retry/)).toBeVisible();
  const field = page.locator('#early-search');
  await field.fill('reliquary');
  const reopened = await field.evaluate(async (input: HTMLInputElement) => {
    const dialog = input.closest('dialog');
    const trigger = document.querySelector<HTMLButtonElement>('#search-toggle');
    if (!dialog || !trigger) throw new Error('Missing search controls');
    const closed = new Promise<void>((resolve) => {
      dialog.addEventListener(
        'close',
        () => {
          resolve();
        },
        { once: true },
      );
    });
    dialog.close();
    trigger.click();
    const previous = input.value;
    input.value = 'agent';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await closed;
    return { open: dialog.open, previous };
  });
  expect(reopened).toEqual({ open: true, previous: '' });
  await expect(page.getByText(/Close and reopen to retry/)).toBeVisible();
  await expect(field).toHaveValue('agent');
  await expect(page.locator('.fast-projects a:visible')).toHaveAttribute('href', '/agent-graph/');
});

test('Use full search switches to a recovered catalog without a third request', async ({
  page,
}) => {
  let requests = 0;
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/search.json', async (route) => {
    if (++requests === 1) return route.fulfill({ status: 503 });
    await waiting;
    await route.continue();
  });
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const dialog = page.locator('#search-dialog');
  await expect(dialog.getByText(/Close and reopen to retry/)).toBeVisible();
  await expect(dialog.locator('[data-full]')).toBeHidden();
  expect(requests).toBe(1);

  // Reopening retries the fetch. Keep focus on a project until it completes
  // so switching to the recovered catalog requires explicit activation.
  try {
    await dialog.locator('[data-close]').click();
    await page.keyboard.press('Control+k');
    await expect.poll(() => requests).toBe(2);
    await dialog.locator('#early-search').fill('agent');
    await dialog.getByRole('link', { name: 'Agent Graph' }).focus();
  } finally {
    release();
  }
  await page.getByRole('button', { name: 'Use full search' }).click();
  await expect(dialog.locator('[cmdk-input]')).toBeFocused();
  await expect(dialog.locator('[cmdk-input]')).toHaveValue('agent');
  await expect(dialog.getByRole('option').first()).toContainText('Agent Graph');
  expect(requests).toBe(2);
});

test('the early search field retains text when the catalog arrives', async ({ page }) => {
  let resume!: () => void;
  const waiting = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/search.json', async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto('/');
  await page.keyboard.press('Control+k');
  try {
    await page.locator('#early-search').fill('share notes');
  } finally {
    resume();
  }
  await expect(page.locator('[cmdk-input]')).toHaveValue('share notes');
  await expect(page.getByRole('option').first()).toContainText('Reliquary-TC');
});
