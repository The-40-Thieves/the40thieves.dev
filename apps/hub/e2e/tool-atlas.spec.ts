import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('keyboard focus clears the sticky Stack Builder dock on narrow screens', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/tools/');
    await page.locator('.ta-info').first().click();
    const link = page.locator('.ta-more a').first();
    const dock = page.locator('.ta-dock');
    await expect(dock).toBeVisible();
    // Place the link behind the sticky bar while focus remains on its predecessor.
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await link.focus();
    await page.keyboard.press('Shift+Tab');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => {
            resolve();
          }),
        ),
    );
    const clearance = (placeBehind = false) =>
      link.evaluate((el, place) => {
        const bar = document.querySelector('.ta-dock');
        if (!bar) throw new Error('Missing Stack Builder dock');
        const top = bar.getBoundingClientRect().top;
        if (place) {
          window.scrollBy({ top: el.getBoundingClientRect().top - top - 4, behavior: 'instant' });
        }
        return bar.getBoundingClientRect().top - el.getBoundingClientRect().bottom;
      }, placeBehind);
    await expect.poll(() => clearance(true)).toBeLessThan(0);
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expect.poll(() => clearance()).toBeGreaterThan(0);
    const select = page.locator('.ta-target select');
    expect(await select.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(
      44,
    );
  }
});

test('the Atlas heading and server directory work without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto('/tools/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: /Tool Atlas/ })).toBeVisible();
    await expect(
      page.getByText('Find MCP tools and build a stack for your coding agent.'),
    ).toBeVisible();
    await expect(page.locator('details.ta-static').first()).toBeVisible();
  } finally {
    await page.close();
  }
});

test('the instrument follows server focus, filters and the stack without renumbering', async ({
  page,
}) => {
  await page.goto('/tools/');
  const station = page.locator('.ta-sky [data-station="agent-graph"]');
  const add = page.getByRole('button', { name: 'Add Agent Graph to stack' });
  await expect(page.getByText('Your stack is empty')).toBeVisible();
  await add.focus();
  await expect(station).toHaveAttribute('data-pointed', 'true');
  const position = await station.getAttribute('transform');
  await add.press('Enter');
  await expect(station).toHaveAttribute('data-on', 'true');
  const number = page.locator('#server-alexandria-mcp .ta-index');
  const bearing = (await page.locator('[data-station="alexandria-mcp"] text').textContent()) ?? '';
  expect(bearing).toMatch(/^\d{2}$/);
  await expect(number).toHaveText(bearing);
  await page.getByLabel('Category').selectOption('Research');
  await expect(number).toHaveText(bearing);
  await expect(station).toHaveAttribute('data-visible', 'false');
  await expect(station).toHaveAttribute('data-on', 'true');
  expect(await station.getAttribute('transform')).toEqual(position);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(station).toHaveAttribute('data-on', 'false');
});

for (const width of [390, 1280]) {
  test(
    'keyboard edits keep focus in the Stack Builder at ' + String(width) + 'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      if (width === 390)
        await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
      await page.goto('/tools/');
      const builder = page.locator('#builder');
      const preset = builder.getByRole('button', { name: 'Try a research stack' });
      const client = builder.getByRole('combobox');
      const remove = builder.locator('.ta-picked button');
      await expect(preset).toBeEnabled();
      await preset.press('Enter');
      await expect(remove).toHaveCount(2);
      await expect(client).toBeFocused();
      await expect(client).toBeInViewport();
      await expect(builder.getByRole('status')).toHaveText(/research stack/i);

      await page.keyboard.press('Tab');
      await expect(remove.first()).toBeFocused();
      // A fractional translation during join-stack can round a 44px target
      // down in the viewport. Measure the final geometry without delaying Tab.
      await builder
        .locator('.ta-picked li')
        .first()
        .evaluate(async (row) => {
          await Promise.all(row.getAnimations().map((animation) => animation.finished));
        });
      const box = await remove.first().boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
      await expect(remove.first()).toHaveCSS('outline-style', 'solid');
      if (width === 390) {
        await expect(builder.locator('.ta-picked li').first()).toHaveCSS('outline-style', 'solid');
      }
      const second = await remove.last().getAttribute('aria-label');
      await page.keyboard.press('Enter');
      await expect(remove).toHaveCount(1);
      await expect(remove).toBeFocused();
      expect(await remove.getAttribute('aria-label')).toBe(second);
      await expect(remove).toBeInViewport();
      await page.keyboard.press('Enter');
      await expect(preset).toBeVisible();
      await expect(client).toBeFocused();

      await preset.press('Space');
      await remove.last().press('Space');
      await expect(remove).toHaveCount(1);
      await expect(remove).toBeFocused();
      await builder.getByRole('button', { name: 'Clear' }).press('Enter');
      await expect(client).toBeFocused();
      await expect(client).toBeInViewport();
      await expect(builder.getByRole('status')).toHaveText('Stack cleared.');

      const add = page.getByRole('button', { name: 'Add Agent Graph to stack' });
      await add.press('Enter');
      await expect(
        page.getByRole('button', { name: 'Remove Agent Graph from stack' }),
      ).toBeFocused();
    },
  );
}

test('holding Enter removes only one server until the key is released', async ({ page }) => {
  await page.goto('/tools/');
  const builder = page.locator('#builder');
  await builder.getByRole('button', { name: 'Try a research stack' }).click();
  const remove = builder.locator('.ta-picked button');
  await remove.first().focus();
  await page.keyboard.down('Enter');
  await expect(remove).toHaveCount(1);
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(remove).toHaveCount(0);
});

test('only successful stack edits cue the title, including Clear and directory edits', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const gate = Promise.withResolvers<boolean>();
  await page.route('**/stacks.json*', async (route) => {
    await gate.promise;
    await route.fulfill({ json: { client: 'cursor', servers: ['codecalc'] } });
  });
  const loading = page.waitForRequest('**/stacks.json*');
  await page.goto('/tools/#stack=b80b20f8-2ff2-4448-bde9-ded892dea163');
  await loading;
  const builder = page.locator('#builder');
  const title = builder.locator('#builder-title');
  await title.evaluate((el) => {
    el.style.setProperty('--motion-arrival', '5000ms');
  });
  const opacity = () => title.evaluate((el) => el.style.opacity);
  const preset = builder.getByRole('button', { name: 'Try a research stack' });
  await expect(preset).toBeDisabled();
  await preset.locator('svg').dispatchEvent('click');
  gate.resolve(true);
  await expect(builder.getByRole('status')).toContainText('Shared stack loaded');
  expect(await opacity()).toBe('');
  for (const button of [
    builder.getByRole('button', { name: 'Clear' }),
    page.getByRole('button', { name: 'Add Agent Graph to stack' }),
    builder.getByRole('button', { name: 'Remove Agent Graph' }),
  ]) {
    await button.click();
    await expect.poll(opacity).not.toBe('');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(opacity).toBe('');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
});

test('a pointer preset keeps the client unchanged and its title cue respects reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tools/');
  const builder = page.locator('#builder');
  const client = builder.getByRole('combobox');
  const title = builder.locator('#builder-title');
  const preset = builder.getByRole('button', { name: 'Try a research stack' });
  await expect(preset).toBeEnabled();
  const originalClient = await client.inputValue();
  await title.evaluate((el) => {
    el.style.setProperty('--motion-arrival', '5000ms');
  });
  await preset.click();
  const opacity = () => title.evaluate((el) => el.style.opacity);
  await expect.poll(opacity).not.toBe('');
  await expect(client).not.toBeFocused();
  await expect(client).toHaveValue(originalClient);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(opacity).toBe('');
  await builder.getByRole('button', { name: 'Clear' }).click();
  await expect(preset).toBeVisible();
  await expect(client).not.toBeFocused();
  await expect(client).toHaveValue(originalClient);
  expect(await opacity()).toBe('');
});

test('the builder loads and validates a selection without a browser policy violation', async ({
  page,
}) => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      document.documentElement.dataset.policyViolation = event.effectiveDirective;
    });
  });
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Add Agent Graph to stack' }).click();
  await expect(
    page.getByRole('button', { name: 'Remove Agent Graph from stack' }).first(),
  ).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-policy-violation');
});

for (const theme of ['dark', 'light']) {
  test('mobile Atlas loads just the ' + theme + ' ridge before hydration', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((value) => {
      localStorage.setItem('the40thieves.theme', value);
    }, theme);
    const ridges: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/brand/summit-')) ridges.push(path);
    });
    await page.goto('/tools/');
    await expect(page.getByRole('button', { name: 'Add Agent Graph to stack' })).toBeEnabled();
    const path =
      theme === 'dark' ? '/brand/summit-night-small.webp' : '/brand/summit-day-small.webp';
    await expect(page.locator('link[rel="preload"][as="image"]')).toHaveAttribute('href', path);
    expect(ridges).toEqual([path]);
  });
}

test('the compact category control stays inside the page when filtering', async ({ page }) => {
  await page.goto('/tools/');
  const category = page.getByLabel('Category');
  await expect(category).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 620, 621]) {
    await page.setViewportSize({ width, height: 720 });
    await category.focus();
    await expect(category).toBeFocused();
    await expect(page.locator('.ta-filters .ta-select')).toHaveCSS('outline-style', 'solid');
    for (const value of ['Research', '']) {
      await category.selectOption(value);
      await expect(category).toHaveValue(value);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
});

test('long configuration values fit a narrow builder without changing the export', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/tools/');
  const builder = page.locator('#builder');
  await builder.getByRole('button', { name: 'Try a research stack' }).click();
  const preview = builder.getByLabel('Configuration preview');
  await page.evaluate(() => document.fonts.ready);
  for (const client of ['claude-code', 'cursor', 'vscode']) {
    await builder.getByRole('combobox').selectOption(client);
    await expect(preview).toContainText('@the-40-thieves/alexandria-mcp');
    expect(await preview.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    const lines = await preview.locator('.ta-code-line').evaluateAll((rows) =>
      rows.map((row) => {
        const copy = row.cloneNode(true) as HTMLElement;
        copy.querySelector('[aria-hidden]')?.remove();
        return copy.textContent;
      }),
    );
    const saved = page.waitForEvent('download');
    await builder.getByRole('button', { name: 'Download config' }).click();
    expect(await readFile(await (await saved).path(), 'utf8')).toBe(lines.join('\n') + '\n');
  }
});

test('a tool search adds its server and exports the selected client format', async ({ page }) => {
  await page.goto('/tools/');
  const search = page.getByRole('searchbox', { name: 'Search servers and tools' });
  await expect(page.getByText('Your stack is empty')).toBeVisible();
  await search.fill('file history');
  await expect(page.locator('.ta-tools')).toContainText('file_history');
  await page.locator('.ta-info').first().click();
  await expect(page.locator('.ta-extra')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Agent Graph to stack' }).click();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByLabel('Category').selectOption('Research');
  await expect(page.getByRole('button', { name: 'Add Agent Graph to stack' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Alexandria MCP to stack' }).click();
  await page.getByRole('combobox', { name: 'Client', exact: true }).selectOption('vscode');
  await page.reload();
  await expect(page.locator('.ta-picked li')).toHaveCount(2);
  await expect(page.getByRole('combobox', { name: 'Client', exact: true })).toHaveValue('vscode');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download config' }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe('mcp.json');
  expect(JSON.parse(await readFile(await download.path(), 'utf8'))).toMatchObject({
    servers: { 'agent-graph': { type: 'stdio' }, alexandria: { command: 'npx' } },
  });
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('Your stack is empty')).toBeVisible();
  await page.reload();
  await expect(page.locator('.ta-target select')).toHaveValue('vscode');
});

test('anonymous links restore only the selected client and IDs on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = 'b80b20f8-2ff2-4448-bde9-ded892dea163';
  const stack = { client: 'cursor', servers: ['alexandria-mcp', 'codecalc'] };
  await page.route('**/stacks.json*', async (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual(stack);
      await route.fulfill({ json: { id } });
    } else {
      expect(new URL(request.url()).searchParams.get('id')).toBe(id);
      await route.fulfill({ json: stack });
    }
  });
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Try a research stack' }).click();
  const directoryUrl = page.url();
  await page.locator('.ta-jump').click();
  await expect(page).toHaveURL(directoryUrl + '#builder');
  await expect(page.locator('#builder')).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(directoryUrl);
  await page.goForward();
  await expect(page).toHaveURL(directoryUrl + '#builder');
  await page.getByRole('combobox', { name: 'Client', exact: true }).selectOption('cursor');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const link = await page.getByLabel('Stack link').inputValue();
  expect(link).toBe(directoryUrl + '#stack=' + id);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.evaluate(() => {
    window.scrollTo(0, 460);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.goto(link);
  await expect(page.locator('.ta-status')).toContainText('Shared stack loaded');
  await expect(page.locator('.ta-picked li')).toHaveCount(2);
  await expect(page.locator('.ta-builder-title')).toBeInViewport();
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page).toHaveURL(link);
  await page.reload();
  await expect(page.locator('.ta-picked li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove CodeCalc', exact: true }).click();
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('.ta-picked li')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('failed sharing leaves the local stack usable', async ({ page }) => {
  await page.route('**/stacks.json*', async (route) => {
    await route.fulfill({ status: 503 });
  });
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Try a research stack' }).click();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.locator('.ta-status')).toContainText('Sharing is unavailable');
  await expect(page.getByRole('button', { name: 'Download config' })).toBeEnabled();
});

test('a failed shared link keeps the saved local stack available', async ({ page }) => {
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Try a research stack' }).click();
  await page.goto('/tools/#stack=invalid');
  await expect(page.locator('.ta-status')).toContainText('local selection');
  await expect(page.locator('.ta-picked li')).toHaveCount(2);
});
test('search respects manual expansion and browse-only tools', async ({ page }) => {
  await page.goto('/tools/');
  await expect(page.getByText('Your stack is empty')).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Search servers and tools' });
  await search.fill('   ');
  await expect(page.getByRole('button', { name: 'Reset filters' })).toHaveCount(0);
  await search.fill('soundboost');
  await expect(page.locator('.ta-tools')).toContainText('soundboost_discover_tools');
  await expect(
    page.getByRole('link', { name: 'Setup guide for SoundBoost.ai Toolkit' }),
  ).toHaveAttribute('href', /soundboost/i);
  await page.locator('.ta-info').click();
  await search.fill('file_history');
  await expect(page.locator('.ta-tools')).toContainText('file_history');
  await search.fill('soundboost_discover');
  await expect(page.locator('.ta-info')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.ta-extra')).toHaveCount(0);
});
test('a slow share cannot replace a later edit', async ({ page }) => {
  const gate = Promise.withResolvers<boolean>();
  await page.route('**/stacks.json', async (route) => {
    await gate.promise;
    await route.fulfill({ json: { id: 'b80b20f8-2ff2-4448-bde9-ded892dea163' } });
  });
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Try a research stack' }).click();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.getByRole('button', { name: 'Add Agent Graph to stack' }).click();
  gate.resolve(true);
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeEnabled();
  await expect(page.locator('.ta-link')).toHaveCount(0);
  await expect(page.locator('.ta-picked li')).toHaveCount(3);
});

test('skip and builder links work before hydration and preserve a shared stack', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 740 });
  const gate = Promise.withResolvers<boolean>();
  await page.route('**/ToolAtlas.*.js', async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.route('**/stacks.json*', async (route) => {
    await route.fulfill({ json: { client: 'cursor', servers: ['codecalc'] } });
  });
  const hash = '#view=directory&stack=b80b20f8-2ff2-4448-bde9-ded892dea163';
  try {
    await page.goto('/tools/' + hash, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.ta-target select')).toBeDisabled();
    const builder = page.locator('.ta-builder');
    await builder.evaluate((el) => {
      el.removeAttribute('id');
    });
    await page.locator('.ta-jump').click();
    expect(new URL(page.url()).hash).toBe(hash);
    await builder.evaluate((el) => {
      el.id = 'builder';
    });
    await page.locator('.skip-link').press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();
    await page.locator('.ta-jump').click();
    await expect(page.locator('#builder')).toBeFocused();
    expect(new URL(page.url()).hash).toBe(hash);
  } finally {
    gate.resolve(true);
  }
  await expect(page.locator('.ta-status')).toContainText('Shared stack loaded');
  await expect(page.locator('.ta-picked li')).toHaveCount(1);
  await page.locator('[data-walk=stack] summary').click();
  await page.locator('a[href="#server-directory"]').click();
  await expect(page.locator('#server-directory')).toBeFocused();
  expect(new URL(page.url()).hash).toBe(hash);
  await expect(page.locator('.ta-picked li')).toHaveCount(1);
  await page.locator('.ta-jump').click();
  expect(new URL(page.url()).hash).toBe(hash);
  await page.getByRole('button', { name: 'Remove CodeCalc', exact: true }).click();
  expect(new URL(page.url()).hash).toBe('#view=directory');
});

for (const { section, width, focus } of [
  { section: '', width: 390, focus: '#main-content' },
  { section: '#builder', width: 390, focus: '#builder' },
  { section: '', width: 375, focus: '#server-directory' },
  { section: '', width: 320, focus: '.ta-row:nth-child(3)' },
  { section: '', width: 360, focus: '.ta-builder-title button' },
  { section: '', width: 1280, focus: '.ta-target select' },
]) {
  test(
    'Back from an early shared link restores the local stack at ' +
      (section || 'the directory') +
      ' at ' +
      String(width),
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 178 : width <= 375 ? 320 : 740 });
      let savedY = 0;
      await page.addInitScript(() => {
        Object.defineProperty(AbortSignal, 'any', { value: undefined });
      });
      const gate = Promise.withResolvers<boolean>();
      await page.route('**/ToolAtlas.*.js', async (route) => {
        await gate.promise;
        await route.continue();
      });
      await page.route('**/stacks.json*', async (route) => {
        await route.fulfill({ json: { client: 'cursor', servers: ['codecalc'] } });
      });
      const hash = '#stack=b80b20f8-2ff2-4448-bde9-ded892dea163';
      try {
        await page.goto('/tools/', { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => {
          localStorage.setItem(
            'the40thieves.stack.v1',
            JSON.stringify({ client: 'cursor', servers: ['agent-graph'] }),
          );
        });
        if (width === 375) {
          const dockTop = await page
            .locator('.ta-dock')
            .evaluate((el) => window.innerHeight - el.getBoundingClientRect().height);
          await page.locator('.ta-filters select').evaluate((el, top) => {
            window.scrollBy({
              top: el.getBoundingClientRect().bottom - top - 8,
              behavior: 'instant',
            });
          }, dockTop);
          const overlap = await page.locator('.ta-filters select').evaluate((el) => {
            const bar = document.querySelector('.ta-dock');
            if (!bar) throw new Error('Missing dock');
            return el.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
          });
          expect(overlap).toBeGreaterThan(0);
          expect(overlap).toBeLessThan(20);
          savedY = await page.evaluate(() => window.scrollY);
          expect(savedY).toBeGreaterThan(0);
        }
        if (width === 320) {
          await page.locator(focus).evaluate((el) => {
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
          });
          savedY = await page.evaluate(() => window.scrollY);
          expect(savedY).toBeGreaterThan(0);
        }
        if (width === 360) {
          await page.locator(focus).evaluate((el) => {
            window.scrollBy({
              top: el.getBoundingClientRect().bottom - window.innerHeight + 16,
              behavior: 'instant',
            });
          });
          savedY = await page.evaluate(() => window.scrollY);
          await expect(page.locator('.ta-jump')).toBeInViewport();
          await expect(page.locator(focus)).toBeInViewport();
          await expect(page.locator('.ta-target select')).not.toBeInViewport();
        }
        if (width === 1280) {
          await page.locator('#server-directory').evaluate((el) => {
            el.scrollIntoView({ block: 'start', behavior: 'instant' });
          });
          savedY = await page.evaluate(() => window.scrollY);
          expect(savedY).toBeGreaterThan(0);
        }
        if (section) {
          await page.locator('.ta-jump').click();
          await expect(page).toHaveURL(/#builder$/);
        }
        await page.evaluate((value) => {
          location.hash = value;
        }, hash);
        await expect(page.locator('.ta-target select')).toBeDisabled();
      } finally {
        gate.resolve(true);
      }
      await expect(page.locator('.ta-picked')).toContainText('CodeCalc');
      const saving = Promise.withResolvers<boolean>();
      await page.route('**/stacks.json', async (route) => {
        await saving.promise;
        await route.fulfill({ json: { id: 'b80b20f8-2ff2-4448-bde9-ded892dea163' } });
      });
      const share = page.getByRole('button', { name: 'Share', exact: true });
      const started = page.waitForRequest('**/stacks.json');
      await share.click();
      await started;
      await page.getByRole('button', { name: 'Remove CodeCalc', exact: true }).focus();
      await page.context().setOffline(true);
      try {
        await page.goBack();
        expect(new URL(page.url()).hash).toBe(section);
        await expect(page.locator('.ta-picked')).toContainText('Agent Graph');
        await expect(page.locator('.ta-status')).not.toContainText('Shared stack loaded');
        await expect(page.locator(focus)).toBeFocused();
        await expect(page.locator(focus)).toBeInViewport();
        await expect(share).toBeEnabled();
        if (!section) await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(savedY);
        if (width === 320) {
          await page.keyboard.press('Tab');
          await expect(page.locator(focus + ' .ta-info')).toBeFocused();
          await expect
            .poll(() =>
              page
                .locator(focus + ' strong')
                .first()
                .evaluate((el) => {
                  const label = el.getBoundingClientRect();
                  const top =
                    document.querySelector('.masthead')?.getBoundingClientRect().bottom ?? 0;
                  const bottom =
                    document.querySelector('.ta-dock')?.getBoundingClientRect().top ??
                    window.innerHeight;
                  return label.top >= top - 0.5 && label.bottom <= bottom + 0.5;
                }),
            )
            .toBe(true);
        }
        if (width === 375) {
          await page.keyboard.press('Tab');
          await expect(page.locator('.ta-search input')).toBeFocused();
        }
      } finally {
        saving.resolve(true);
        await page.context().setOffline(false);
      }
      await page.goForward();
      await expect(page.locator('.ta-picked')).toContainText('CodeCalc');
    },
  );
}

for (const area of ['tools', 'actions']) {
  test(
    'Back within expanded ' + area + ' restores a noninteractive anchor before Tab',
    async ({ page }) => {
      await page.setViewportSize({ width: area === 'tools' ? 320 : 250, height: 178 });
      await page.route('**/stacks.json*', async (route) => {
        await route.fulfill({ json: { client: 'cursor', servers: ['codecalc'] } });
      });
      const hash = '#stack=b80b20f8-2ff2-4448-bde9-ded892dea163';
      await page.goto('/tools/' + hash);
      const remove = page.getByRole('button', { name: 'Remove CodeCalc', exact: true });
      await expect(remove).toBeEnabled();
      await page.locator('#server-agent-graph').press('Enter');
      const tools = page.locator(area === 'tools' ? '.ta-tools' : '.ta-more');
      await expect(tools).toBeVisible();
      const place = area === 'tools' ? tools : tools.locator('.ta-anchor').last();
      // Save a local history entry over the expanded list without collapsing the row.
      await place.evaluate((el, fragment) => {
        localStorage.setItem(
          'the40thieves.stack.v1',
          JSON.stringify({ client: 'cursor', servers: ['agent-graph'] }),
        );
        history.replaceState(null, '', location.pathname);
        const rect = el.getBoundingClientRect();
        window.scrollBy({
          top: rect.top + rect.height / 2 - window.innerHeight / 2,
          behavior: 'instant',
        });
        history.pushState(null, '', fragment);
      }, hash);
      await remove.focus();
      await page.goBack();
      await expect(tools.locator('span:focus')).toHaveCount(1);
      const destination = await tools
        .locator('span:focus')
        .evaluate((el) => el.querySelector('a,button')?.textContent);
      await page.keyboard.press('Tab');
      await expect(page.locator('.ta-extra :focus')).toHaveCount(1);
      if (destination) await expect(page.locator('.ta-extra :focus')).toHaveText(destination);
      if (area === 'actions') {
        const active = await tools
          .locator(':focus')
          .evaluate((el) => el.getBoundingClientRect().top);
        const first = await tools
          .locator('.ta-anchor')
          .first()
          .evaluate((el) => el.getBoundingClientRect().top);
        expect(active).toBeGreaterThan(first);
      }
    },
  );
}

test('a pending shared stack respects keyboard navigation on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const gate = Promise.withResolvers<boolean>();
  await page.route('**/stacks.json*', async (route) => {
    await gate.promise;
    await route.fulfill({ json: { client: 'cursor', servers: ['codecalc'] } });
  });
  const loading = page.waitForRequest('**/stacks.json*');
  await page.goto('/tools/#stack=b80b20f8-2ff2-4448-bde9-ded892dea163');
  await loading;
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  gate.resolve(true);
  await expect(page.locator('.ta-status')).toContainText('Shared stack loaded');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page.locator('.ta-builder-title')).not.toBeInViewport();
});

for (const timing of ['direct', 'before scroll', 'after scroll']) {
  test(
    'scrolling before hydration prevents a jump with stack fragment ' + timing,
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const gate = Promise.withResolvers<boolean>();
      await page.route(/\/ToolAtlas\.[^/]+\.js$/, async (route) => {
        await gate.promise;
        await route.continue();
      });
      await page.route('**/stacks.json*', async (route) => {
        await route.fulfill({ json: { client: 'cursor', servers: ['agent-graph'] } });
      });
      const script = page.waitForRequest(/\/ToolAtlas\.[^/]+\.js$/);
      const hash = '#stack=b80b20f8-2ff2-4448-bde9-ded892dea163';
      await page.goto('/tools/' + (timing === 'direct' ? hash : ''), { waitUntil: 'commit' });
      await script;
      await expect(page.locator('.ta-rows')).toBeVisible();
      await expect(page.locator('.ta-target select')).toBeDisabled();
      const setFragment = () =>
        page.evaluate(async (value) => {
          const changed = new Promise<void>((resolve) => {
            window.addEventListener(
              'hashchange',
              () => {
                resolve();
              },
              { once: true },
            );
          });
          location.hash = value;
          await changed;
        }, hash);
      if (timing === 'before scroll') await setFragment();
      await page.mouse.move(150, 500);
      await page.mouse.wheel(0, 420);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(350);
      if (timing === 'after scroll') await setFragment();
      gate.resolve(true);
      await expect(page.locator('.ta-status')).toContainText('Shared stack loaded');
      await expect(page.locator('.ta-target select')).toHaveValue('cursor');
      await page.evaluate(
        () =>
          new Promise<boolean>((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                resolve(true);
              }),
            ),
          ),
      );
      await expect(page.locator('#builder')).not.toBeFocused();
      await expect(page.locator('.ta-builder-title')).not.toBeInViewport();
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(350);
    },
  );
}
