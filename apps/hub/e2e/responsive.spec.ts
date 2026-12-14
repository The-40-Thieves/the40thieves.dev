import { expect, test } from '@playwright/test';

test('mobile navigation is collapsed before deferred scripts run', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 });
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') {
        const menu = document.querySelector('.menu-toggle');
        const nav = document.getElementById('main-nav');
        if (menu && !menu.hasAttribute('hidden') && nav && !nav.getClientRects().length) {
          document.documentElement.dataset.menuReady = 'true';
        }
      }
    });
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-menu-ready', 'true');
});

test('mobile menu stays open on panel padding and closes outside', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await menu.click();
  await nav.click({ position: { x: 4, y: 12 } });
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(nav).toBeVisible();
  await page.mouse.click(4, 800);
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(nav).toBeHidden();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  test('mobile navigation stays available', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.menu-toggle')).toBeHidden();
    await expect(page.locator('#main-nav').getByRole('link', { name: 'Playground' })).toBeVisible();
    await expect(
      page.locator('#main-nav').getByRole('link', { name: 'Design library' }),
    ).toBeVisible();
  });
});

for (const width of [320, 768, 1440]) {
  test(`shared navigation and pages fit a ${String(width)}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      '/',
      '/reliquary-tc/',
      '/agent-graph/',
      '/codecalc/',
      '/alexandria/try/',
      '/alexandria/sources/',
      '/design/library/',
    ]) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const navigation = page.getByRole('navigation', { name: 'Main navigation' });
      const menu = page.getByRole('button', { name: 'Menu', exact: true });
      if (width <= 960) await menu.click();
      await expect(navigation.getByRole('link', { name: 'Playground' })).toBeVisible();
      await expect(navigation.getByRole('link', { name: 'Design library' })).toBeVisible();
      if (width <= 960) {
        await page.keyboard.press('Escape');
        await expect(navigation).toBeHidden();
        await expect(menu).toBeFocused();
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path,
      ).toBeLessThanOrEqual(width);
    }
  });
}

test('mobile loads the header and Incised first and defers the footer artwork', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const artwork: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/brand\/(Veil-Horizontal|Joined-Wordmark)-/.test(path)) artwork.push(path);
  });
  await page.goto('/');
  const marks = page.getByRole('img', { name: 'The 40 Thieves', exact: true });
  await expect(marks).toHaveCount(2);
  await marks.first().evaluate((image: HTMLImageElement) => image.decode());
  expect(artwork).toEqual(['/brand/Veil-Horizontal-Ivory.svg']);
  await marks.last().scrollIntoViewIfNeeded();
  await marks.last().evaluate((image: HTMLImageElement) => image.decode());
  expect(artwork).toEqual(['/brand/Veil-Horizontal-Ivory.svg', '/brand/Joined-Wordmark-Ivory.svg']);
  expect(
    await marks.evaluateAll((images) =>
      images.every((image) => image instanceof HTMLImageElement && image.naturalWidth > 0),
    ),
  ).toBe(true);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveCSS('font-family', /Thieves Incised/);
  await expect(heading).toHaveText('Reliquary-TC');
  expect(
    await page.evaluate(async () => {
      const faces = await document.fonts.load('oblique 7deg 400 48px "Thieves Incised"');
      return faces.length;
    }),
  ).toBeGreaterThan(0);
});

test('the flagship title and vault labels fit without overlap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hero = page.locator('.hero');
  await hero.getByText('Graph', { exact: true }).click();
  for (const width of [320, 390, 801, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const problems = await hero.evaluate(async (section) => {
      await document.fonts.ready;
      const title = section.querySelector('h1');
      const graph = section.querySelector('.preview .graph svg[role="img"]');
      if (!title || !graph) throw new Error('Missing flagship title or graph');

      const issues: string[] = [];
      const bounds = graph.getBoundingClientRect();
      const labels = [...graph.querySelectorAll('text')].filter(
        (node) => node.getClientRects().length,
      );
      if (!labels.length) issues.push('Missing graph labels');
      if (title.scrollWidth > title.clientWidth + 1) issues.push('Title exceeds its column');

      // Allow fractional pixel rounding when the SVG scales to its container.
      const overlaps = (a: DOMRect, b: DOMRect) =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      if (overlaps(title.getBoundingClientRect(), bounds)) issues.push('Title overlaps graph');
      for (const [i, label] of labels.entries()) {
        const box = label.getBoundingClientRect();
        if (
          box.left < bounds.left - 1 ||
          box.right > bounds.right + 1 ||
          box.top < bounds.top - 1 ||
          box.bottom > bounds.bottom + 1
        ) {
          issues.push(`Clipped label: ${label.textContent.trim()}`);
        }
        for (const other of labels.slice(i + 1)) {
          if (overlaps(box, other.getBoundingClientRect())) {
            issues.push(
              `Overlapping labels: ${label.textContent.trim()} and ${other.textContent.trim()}`,
            );
          }
        }
      }
      return issues;
    });
    expect(problems, `Flagship at ${String(width)}px`).toEqual([]);
  }
});

test('project artwork stays clear of the text on hover', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const cards = page.locator('.ecosystem article > a');
  await expect(cards).toHaveCount(2);
  for (const width of [320, 390, 460, 461, 800, 801, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const card of await cards.all()) {
      await card.hover();
      const overlaps = await card.evaluate(async (link) => {
        await document.fonts.ready;
        const art = link.querySelector('.illustration')?.getBoundingClientRect();
        if (!art) throw new Error('Missing project artwork');
        return [...link.querySelectorAll('.project-name, .summary, .destination')]
          .filter((item) => {
            const box = item.getBoundingClientRect();
            return box.right > art.left && box.top < art.bottom && box.bottom > art.top;
          })
          .map((item) => `${link.id} .${item.className}`);
      });
      expect(overlaps, `Project artwork at ${String(width)}px`).toEqual([]);
    }
  }
});

test('the flagship shows the same sample note across sessions and links to its page', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('radio', { name: 'Recall' })).toBeChecked();
  const terms = page.getByRole('combobox', { name: 'Sample search term' });
  await expect(page.locator('.result mark')).toHaveText('French press');
  await terms.selectOption('cold brew');
  await expect(page.getByText('No match in this sample')).toBeVisible();
  await terms.selectOption('pour over');
  await page.getByRole('button', { name: 'View saved note' }).click();
  await expect(page.getByRole('radio', { name: 'Note' })).toBeFocused();
  await expect(page.locator('.note mark')).toHaveText('Pour over');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('img', { name: /Coffee Brewing Methods/ })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(terms).toHaveValue('pour over');
  await expect(page.locator('.result mark')).toHaveText('Pour over');
  await page.getByRole('link', { name: 'Explore Reliquary' }).click();
  await expect(page).toHaveURL(/\/reliquary-tc\/$/);
  await expect(page.getByText('npx reliquary-tc /path/to/vault', { exact: true })).toBeVisible();
});

test('the light homepage supports keyboard exploration with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to light mode' }).press('Enter');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await page.getByRole('radio', { name: 'Recall' }).press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Note' })).toBeChecked();
  await expect(page.locator('.featured .preview .note')).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Graph' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Explore graph' })).toBeVisible();

  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page).toHaveURL(/#projects$/);
  await expect(page.getByRole('heading', { name: 'Agent ecosystem' })).toBeInViewport();
  await expect(page.getByRole('link', { name: /Caravanserai.*In development/ })).toHaveAttribute(
    'href',
    'https://github.com/The-40-Thieves/caravanserai',
  );
  const preview = page.getByText('Preview the task board');
  await preview.press('Enter');
  const start = page.getByRole('button', { name: 'Start Add vault search' });
  await start.scrollIntoViewIfNeeded();
  await expect(start).toBeEnabled();
  await preview.press('Enter');
  await expect(start).toBeHidden();
  await page.getByText('Preview file history').press('Enter');
  await page.getByRole('tab', { name: 'theme.css' }).click();
  await expect(page.getByText(/Improved contrast/)).toBeVisible();
  await page.getByRole('link', { name: /Agent Graph/ }).press('Enter');
  await expect(page).toHaveURL(/\/agent-graph\/$/);
  await page.goto('/#project-alexandria-mcp');
  await page.getByRole('link', { name: /Run a real search/ }).click();
  await expect(page).toHaveURL(/\/alexandria\/try\/$/);
  await expect(page.getByRole('heading', { name: 'Try alexandria', exact: true })).toBeVisible();
});

test('keyboard users can skip shared navigation', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('theme choice updates the artwork and survives navigation and reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const light = page.getByRole('button', { name: 'Switch to light mode' });
  const dark = page.getByRole('button', { name: 'Switch to dark mode' });
  const marks = page.getByRole('img', { name: 'The 40 Thieves', exact: true });
  await expect(marks.first()).toHaveCSS('filter', 'none');
  await light.press('Enter');
  await expect(dark).toBeFocused();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 247, 243)');
  await expect(marks).toHaveCount(2);
  for (const mark of await marks.all()) {
    await expect(mark).toHaveAttribute('src', /-Ivory\.svg$/);
    await expect(mark).toHaveCSS('filter', 'brightness(0)');
    await mark.scrollIntoViewIfNeeded();
    await expect(mark).toHaveJSProperty('complete', true);
    expect(await mark.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
  await page.reload();
  await expect(dark).toBeVisible();
  await expect(marks.first()).toHaveCSS('filter', 'brightness(0)');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByText('Playground').click();
  await expect(page).toHaveURL(/\/alexandria\/try\/$/);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await dark.click();
  await page.goBack();
  await expect(light).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(marks.first()).toHaveCSS('filter', 'none');
});

test('project links open interactive previews and lead to project pages', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.locator('#project-alexandria-mcp summary').click();
  await page.getByText('Medicine', { exact: true }).click();
  await expect(page.getByText('Sleep and memory')).toBeVisible();
  await page.locator('#project-audio-forge summary').click();
  const gain = page.getByRole('slider', { name: 'Preview gain' });
  await gain.scrollIntoViewIfNeeded();
  await expect(gain).toBeInViewport();
  await gain.press('ArrowLeft');
  await expect(gain).toHaveAttribute('aria-valuetext', '-1 dB');
  await page.locator('#project-codecalc summary').click();
  await page.getByRole('spinbutton', { name: 'Decimal' }).fill('255');
  await expect(page.getByText('0xFF', { exact: true })).toBeVisible();
  await page.locator('#project-codecalc').getByText('Explore project').click();
  await expect(page).toHaveURL(/\/codecalc\/$/);
  await page.getByRole('spinbutton', { name: 'Decimal' }).fill('65536');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('0x28', { exact: true })).toBeHidden();
});

test('library filters combine, reset and link to categories', async ({ page }) => {
  await page.goto('/design/library/');
  const query = page.getByRole('searchbox');
  await query.fill('Figma');
  await expect(page.getByRole('link', { name: 'Figma Motion', exact: true })).toBeVisible();
  const result = page.getByRole('link', { name: 'Figma Motion', exact: true });
  const category = await result.evaluate((link) => link.closest('details')?.id);
  const use = await result.evaluate((link) => link.closest('li')?.dataset.use);
  if (!category || !use) throw new Error('Resource is missing its category or usage');
  await page.getByRole('combobox', { name: 'Category' }).selectOption(category);
  await page.getByRole('combobox', { name: 'Usage' }).selectOption(use);
  await expect(result).toBeVisible();
  await expect(page.locator('.category:not([hidden])')).toHaveCount(1);
  await expect(
    page.locator(`.category:not([hidden]) li:not([hidden]):not([data-use="${use}"])`),
  ).toHaveCount(0);
  await query.fill('zzzz-unmatched');
  await expect(page.getByText(/No matches/)).toBeVisible();
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('button', { name: 'Expand all' }).click();
  await expect(page.locator('.category:not([open])')).toHaveCount(0);
  const link = page.getByText('Permalink', { exact: true }).first();
  await link.click();
  await page.reload();
  await expect(link).toBeVisible();
  await expect(page.locator('.category[open]')).toHaveCount(1);
});

test('theme switch works when storage is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage disabled');
      },
    });
  });
  await page.goto('/codecalc/');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
});
