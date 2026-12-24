import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the guide example opens the published Shell command without a local model', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'LanguageModel', { value: undefined, configurable: true });
  });
  await page.goto('/projects/');
  await page.locator('#guide-open').click();
  const dialog = page.getByRole('dialog', { name: 'Project guide' });
  const prompt = dialog.getByLabel('Search published guides');
  await expect(prompt).toHaveAttribute('placeholder', 'Install Agent Graph');
  await prompt.fill('Install Agent Graph');
  await prompt.press('Enter');
  await expect(dialog.locator('code')).toContainText(
    'cargo install --git https://github.com/The-40-Thieves/agent-graph.git',
  );
});

for (const width of [375, 1280]) {
  test('Project guide at ' + String(width) + 'px keeps setup client-specific', async ({ page }) => {
    await page.setViewportSize({ width, height: 810 });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'LanguageModel', { value: undefined, configurable: true });
    });
    await page.goto('/projects/');
    if (width === 375) await page.getByRole('button', { name: 'Switch to light mode' }).click();
    const open = page.getByRole('button', { name: 'Project guide' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Project guide' });
    await expect(dialog.getByLabel('Ask on this device')).toHaveCount(0);
    await dialog.getByRole('combobox', { name: 'Client' }).selectOption('cursor');
    await dialog.getByRole('button', { name: /View setup for reliquary/i }).click();
    await expect(dialog.locator('code')).toContainText('mcpServers');
    await dialog.getByRole('combobox', { name: 'Project' }).selectOption('agent-graph');
    await expect(dialog.getByText(/No Cursor setup/)).toBeVisible();
    await expect(dialog.locator('code')).toHaveCount(0);
    await dialog.getByRole('button', { name: /Show Shell instead/ }).click();
    await expect(dialog.locator('code')).toContainText('cargo install');
    await dialog.getByRole('button', { name: 'Compare' }).click();
    await dialog.getByLabel('Second project').selectOption('caravanserai');
    await expect(dialog.getByLabel('First project')).toHaveValue('agent-graph');
    await expect(
      dialog.getByLabel('First project').locator('option[value=caravanserai]'),
    ).toHaveJSProperty('disabled', true);
    expect(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    const results = await new AxeBuilder({ page }).include('#guide').analyze();
    expect(
      results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
    await expect(page.locator('#repo-filter')).toBeVisible();
  });
}

test('Back and Forward keep the guide in sync with its link', async ({ page }) => {
  await page.goto('/projects/');
  await expect(page.locator('#guide-open')).toBeVisible();
  await page.evaluate(() => {
    location.hash = 'guide';
  });
  const guide = page.getByRole('dialog', { name: 'Project guide' });
  await expect(guide).toBeVisible();
  await page.goBack();
  await expect(guide).toBeHidden();
  await page.goForward();
  await expect(guide).toBeVisible();
  await guide.getByRole('button', { name: 'Close' }).click();
  await expect(guide).toBeHidden();
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(page.locator('#guide-open')).toBeFocused();
});

test('a queued close cannot clear the link of a reopened guide', async ({ page }) => {
  await page.goto('/projects/#guide');
  const guide = page.locator('#guide');
  await expect(guide).toBeVisible();
  // Reproduce rapid Back and Forward before the browser delivers the close event.
  await guide.evaluate(async (dialog) => {
    if (!(dialog instanceof HTMLDialogElement)) throw new Error('Expected a guide dialog');
    const closed = new Promise<Event>((resolve) => {
      dialog.addEventListener('close', resolve, { once: true });
    });
    dialog.close();
    dialog.showModal();
    await closed;
  });
  await expect(page).toHaveURL(/#guide$/);
  await page.reload();
  await expect(guide).toBeVisible();
});

test('local model can request an approved view but cannot inject a command', async ({ page }) => {
  await page.addInitScript(() => {
    let count = 0;
    Object.defineProperty(window, 'LanguageModel', {
      configurable: true,
      value: {
        availability: () => Promise.resolve('available'),
        create: () =>
          Promise.resolve({
            prompt: () =>
              Promise.resolve(
                JSON.stringify({
                  view: 'setup',
                  slugs: ['reliquary-tc'],
                  client: 'vscode',
                  ...(count++ ? { command: 'bad-command' } : {}),
                }),
              ),
            destroy() {},
          }),
      },
    });
  });
  await page.goto('/projects/#guide');
  const dialog = page.getByRole('dialog', { name: 'Project guide' });
  await dialog.getByLabel('Ask on this device').fill('Show Reliquary in VS Code');
  const ask = dialog.getByRole('button', { name: 'Ask', exact: true });
  await ask.click();
  await expect(dialog.locator('code')).toContainText('servers');
  await ask.click();
  await expect(dialog.getByText(/Try naming/)).toBeVisible();
  await expect(dialog).not.toContainText('bad-command');
  await expect(dialog.locator('code')).toContainText('servers');
  // This model only returns invalid setup replies after its first result.
  // A client list must instead come directly from the published catalog.
  await dialog.getByLabel('Ask on this device').fill('Which tools have Cursor setup?');
  await ask.click();
  await expect(dialog.getByRole('button', { name: 'By client' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(dialog.getByRole('combobox', { name: 'Client' })).toHaveValue('cursor');
  await expect(dialog.getByRole('button', { name: /View setup for reliquary/i })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /View setup for agent graph/i })).toHaveCount(0);
});

test('only typing starts preparation, with one session and no inference before Ask', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    let created = 0;
    let destroyed = 0;
    Object.defineProperty(window, 'LanguageModel', {
      configurable: true,
      value: {
        availability: () => Promise.resolve('available'),
        create: () => {
          const log = document.documentElement.dataset;
          log.created = String(++created);
          return Promise.resolve({
            prompt: () => {
              log.prompted = 'yes';
              return Promise.resolve('{"view":"discover","slugs":[],"client":"cursor"}');
            },
            destroy: () => {
              log.destroyed = String(++destroyed);
            },
          });
        },
      },
    });
  });
  await page.goto('/projects/#guide');
  const html = page.locator('html');
  const input = page.getByLabel('Ask on this device');
  await input.focus();
  await expect(html).not.toHaveAttribute('data-created');
  await input.pressSequentially('I need help');
  await expect(html).toHaveAttribute('data-created', '1');
  await expect(html).not.toHaveAttribute('data-prompted');
  await page.clock.fastForward(31_000);
  await expect(html).toHaveAttribute('data-destroyed', '1');
  await input.fill('Which client is best?');
  await expect(html).toHaveAttribute('data-created', '2');
  await input.fill('Show Reliquary-TC setup for Cursor');
  await expect(html).toHaveAttribute('data-destroyed', '2');
  await input.press('Enter');
  await expect(page.locator('#guide code')).toBeVisible();
  await expect(html).not.toHaveAttribute('data-prompted');
  await input.fill('I need a client');
  await input.press('Enter');
  await expect(html).toHaveAttribute('data-prompted', 'yes');
  await expect(html).toHaveAttribute('data-destroyed', '3');
  await expect(html).toHaveAttribute('data-created', '3');
});

test('a slow local model leaves manual controls usable and stops on dismissal or timeout', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    let aborted = 0;
    Object.defineProperty(window, 'LanguageModel', {
      configurable: true,
      value: {
        availability: () => Promise.resolve('available'),
        create: ({ signal }: { signal: AbortSignal }) =>
          new Promise<never>((_, reject) => {
            signal.addEventListener(
              'abort',
              () => {
                document.documentElement.dataset.aborted = String(++aborted);
                reject(new Error('cancelled'));
              },
              { once: true },
            );
          }),
      },
    });
  });
  await page.goto('/projects/#guide');
  const dialog = page.getByRole('dialog', { name: 'Project guide' });
  const ask = dialog.getByRole('button', { name: 'Ask', exact: true });
  await dialog
    .getByLabel('Ask on this device')
    .fill('I need help configuring Reliquary-TC in Cursor');
  await ask.click();
  await page.clock.fastForward(15_000);
  await expect(dialog.getByText('Thinking…')).toBeVisible();
  await dialog.getByRole('button', { name: 'Compare' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-aborted', '1');
  await ask.click();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-aborted', '2');
  await page.locator('#guide-open').click();
  await ask.click();
  await page.clock.fastForward(31_000);
  await expect(page.locator('html')).toHaveAttribute('data-aborted', '3');
  await expect(dialog.getByText(/Local assistance timed out/)).toBeVisible();
  await expect(ask).toBeEnabled();
});

test('a guide that fails to load says so and keeps the cause in the console', async ({ page }) => {
  const logged: string[] = [];
  page.on('console', (message) => logged.push(message.text()));
  await page.route('**/_astro/ProjectGuideView*', (route) => route.abort());
  await page.goto('/projects/');
  await page.locator('#guide-open').click();
  await expect(page.locator('#guide-body')).toContainText('Could not load the guide');
  expect(logged.join('\n')).toMatch(/The project guide could not load\. .*ProjectGuideView/s);
});
