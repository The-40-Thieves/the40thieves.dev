import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('native example controls', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  for (const [slug, name] of [
    ['aetheris-rs', 'ssd'],
    ['alexandria-mcp', 'route'],
    ['reliquary-tc', 'memory-view'],
  ] as const) {
    test(slug + ' moves the focus ring with the selected example', async ({ page }) => {
      await page.goto('/' + slug + '/');
      const radios = page.locator(`input[type="radio"][name="${name}"]`);
      const current = radios.and(page.locator(':checked'));
      const initial = await current.inputValue();
      await current.focus();
      for (const key of ['ArrowLeft', 'ArrowRight']) {
        await page.keyboard.press(key);
        if (key === 'ArrowLeft') await expect(current).not.toHaveValue(initial);
        else await expect(current).toHaveValue(initial);
        await expect(current).toBeFocused();
        const selected = page.locator('label').filter({ has: current });
        await expect(selected).toHaveCSS('outline-style', 'solid');
        await expect(selected).toHaveCSS('outline-width', '3px');
      }
    });
  }
});

for (const width of [360, 1360]) {
  test('trace a file and finish its task at width ' + String(width), async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.emulateMedia({ reducedMotion: width === 360 ? 'reduce' : 'no-preference' });
    await page.goto('/agent-graph/#demo');
    const graph = page.getByRole('region', { name: 'Sample file history' });
    const diff = graph.getByRole('tabpanel', { name: 'search.ts' }).locator('.trace-change');
    await expect(diff).toContainText('title.startsWith(query)');
    const edit = graph.getByRole('button', { name: /Fixed duplicate results/ });
    await expect(edit).toBeEnabled();
    await edit.press('Enter');
    await expect(edit).toHaveAttribute('aria-pressed', 'true');
    await expect(diff).toContainText('new Set(matches)');
    if (width === 360)
      await expect(graph.locator('path').first()).toHaveCSS('animation-name', 'none');
    await graph.getByRole('button', { name: /mixed-case/ }).click();
    await expect(diff.locator('code')).toHaveCount(1);
    await graph.getByRole('tab', { name: 'theme.css' }).click();
    await expect(
      graph.getByRole('tabpanel', { name: 'theme.css' }).locator('.trace-change'),
    ).toContainText('color-scheme');
    await expect(graph.getByRole('link', { name: /Finish the task/ })).toHaveCount(0);
    await graph.getByRole('tab', { name: 'search.ts' }).click();
    await expect(diff).toContainText('title.startsWith(query)');
    await expect(graph.locator('.trace-change:visible')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.locator('#theme-toggle').click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await page.evaluate(() => document.activeViewTransition?.finished);
    expect((await new AxeBuilder({ page }).include('#demo').analyze()).violations).toEqual([]);
    await graph.getByRole('link', { name: /Finish the task/ }).click();
    const progress = page.getByRole('group', { name: 'Task progress' });
    const stage = progress.locator('[aria-current="step"]');
    await expect(stage).toHaveText('Ready');
    await page.getByRole('button', { name: 'Start Add vault search' }).click();
    await expect(stage).toHaveText('In progress');
    await page.getByRole('button', { name: 'Complete Review linked notes' }).click();
    await expect(progress).toContainText('Review linked notes');
    await expect(stage).toHaveText('Done');
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(stage).toHaveText('Ready');
    await expect(progress).toContainText('Add vault search');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await new AxeBuilder({ page }).include('#demo').analyze()).violations).toEqual([]);
  });
}

test('sample searches trace back to primary citations without sending a query', async ({
  page,
}) => {
  await page.goto('/alexandria-mcp/#demo');
  const requests: string[] = [];
  page.on('request', (request) => {
    if (['fetch', 'xhr', 'ping', 'document'].includes(request.resourceType())) {
      requests.push(request.url());
    }
  });
  for (const [choice, address] of [
    ['Papers', 'https://arxiv.org/abs/1706.03762'],
    ['Medicine', 'https://europepmc.org/article/MED/23589831'],
    [
      'News',
      'https://www.theguardian.com/world/2023/dec/22/montpellier-france-free-public-transport-residents',
    ],
  ] as const) {
    await page.getByRole('radio', { name: choice }).press('Space');
    await expect(page.locator('.citation:visible')).toHaveAttribute('href', address);
  }
  expect(requests).toEqual([]);
});

test('the bit register fits whole rows of touch targets on phones and desktops', async ({
  page,
}) => {
  await page.goto('/codecalc/#demo');
  const keys = page.locator('.register button');
  await expect(keys.first()).toBeVisible();
  await expect(keys).toHaveCount(16);
  for (const width of [320, 360, 390, 430, 480, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const boxes = await keys.evaluateAll((buttons) =>
      buttons.map((button) => {
        const { width, height, top } = button.getBoundingClientRect();
        return { width, height, top };
      }),
    );
    expect(
      Math.min(...boxes.map((b) => Math.min(b.width, b.height))),
      `viewport ${String(width)}`,
    ).toBeGreaterThanOrEqual(44);
    expect(new Set(boxes.map((b) => b.top)).size).toBe(width <= 430 ? 4 : 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('toggling binary keys updates decimal, hex and the project plate', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 790 });
  await page.goto('/codecalc/#demo');
  const number = page.getByRole('spinbutton', { name: 'Decimal' });
  const low = page.getByRole('button', { name: 'Bit 0, value 1', exact: true });
  const high = page.getByRole('button', { name: 'Bit 15, value 32768', exact: true });
  await number.fill('0');
  await high.click();
  await low.press('Enter');
  await expect(number).toHaveValue('32769');
  await expect(low).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.conversion output')).toContainText('1000 0000 0000 0001');
  await expect(page.locator('[data-hex]')).toHaveText('0x8001');
  await expect(page.locator('[data-bit][fill="url(#ruby)"]')).toHaveCount(2);
  await number.fill('65536');
  await expect(low).toBeDisabled();
  await number.fill('65535');
  await expect(page.locator('.register [aria-pressed="true"]')).toHaveCount(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('pressed bit keys keep a check mark when colors and shadows are overridden', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto('/codecalc/#demo');
  const key = page.getByRole('button', { name: 'Bit 0, value 1', exact: true });
  const lamp = key.locator('.lamp');
  await expect(lamp).toHaveCSS('border-top-width', '1px');
  await key.press('Space');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await expect(lamp).toHaveCSS('border-top-width', '0px');
  await expect(lamp).toHaveCSS('border-left-width', '3px');
  await key.press('Space');
  await expect(lamp).toHaveCSS('border-top-width', '1px');
});

test('the builder confirms additions, copying and removal for the current stack', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.resolve() },
    });
  });
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Add Agent Graph to stack' }).click();
  const builder = page.locator('#builder');
  await expect(builder.getByRole('status')).toContainText('Agent Graph added');
  const copy = builder.getByRole('button', { name: 'Copy configuration' });
  await copy.click();
  await expect(copy).toContainText('Copied');
  await builder.getByRole('button', { name: 'Remove Agent Graph', exact: true }).click();
  await expect(builder.getByRole('status')).toContainText('Agent Graph removed');
  await expect(builder).toContainText('Your stack is empty');
});
