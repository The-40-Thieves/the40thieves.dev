import { expect, test } from '@playwright/test';
import { plates } from '../src/lib/project-plates.ts';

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
  const width = await page.evaluate(() => document.body.clientWidth);
  const root = page.locator('html');
  const overflow = await root.evaluate((el) => getComputedStyle(el).overflowY);
  expect(overflow).not.toBe('hidden');
  await menu.click();
  await expect(root).toHaveCSS('overflow-y', 'hidden');
  expect(await page.evaluate(() => document.body.clientWidth)).toBe(width);
  await nav.click({ position: { x: 4, y: 12 } });
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(nav).toBeVisible();
  await page.mouse.click(4, 800);
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(nav).toBeHidden();
  await expect(menu).not.toHaveAttribute('data-scrollbar');
  await expect(root).toHaveCSS('overflow-y', overflow);
  expect(await page.evaluate(() => document.body.clientWidth)).toBe(width);
});

test('mobile navigation returns focus to Menu after a search interruption', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 });
  await page.goto('/tools/');
  const menu = page.locator('.menu-toggle');
  const nav = page.locator('#main-nav');
  const dialog = page.locator('#search-dialog');
  await menu.press('Enter');
  await page.keyboard.press('Tab');
  await expect(nav.getByRole('link').first()).toBeFocused();
  await menu.evaluate((el) => {
    el.addEventListener(
      'focus',
      () => {
        el.setAttribute('data-refocused', '');
      },
      { once: true },
    );
  });
  await page.keyboard.press('Control+k');
  await expect(dialog).toBeVisible();
  await expect(menu).not.toHaveAttribute('data-refocused', '');
  await expect(nav).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.press('Enter');
  const last = nav.getByRole('link').last();
  await last.focus();
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Tab');
  await expect(page.locator('#search-toggle')).toBeFocused();
  await expect(nav).toBeHidden();
});

for (const size of ['standard', 'enlarged', 'large default font']) {
  test(`landscape menu keeps each ${size} link visible in both tab directions`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/projects/');
    await page.evaluate(() => document.fonts.ready);
    const menu = page.locator('.menu-toggle');
    const nav = page.locator('#main-nav');
    if (size === 'enlarged') {
      await nav.evaluate((el) => {
        el.style.setProperty('--type-20', '32px');
      });
    } else if (size === 'large default font') {
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '32px';
      });
    }
    await page.evaluate(() => {
      scrollTo({ top: 680, behavior: 'instant' });
    });
    const readingPosition = await page.evaluate(() => scrollY);
    const clearance = await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollPaddingTop,
    );
    expect(readingPosition).toBeGreaterThan(500);
    await menu.press('Enter');
    await expect(nav).toBeInViewport({ ratio: 1 });
    const links = await nav.getByRole('link').all();
    expect(links.length).toBeGreaterThan(1);
    for (const link of links) {
      await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => scrollY)).toBe(readingPosition);
    }
    for (const link of links.slice(0, -1).reverse()) {
      await page.keyboard.press('Shift+Tab');
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => scrollY)).toBe(readingPosition);
    }
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(nav).toBeHidden();
    expect(await page.evaluate(() => scrollY)).toBe(readingPosition);
    await expect(page.locator('html')).toHaveCSS('scroll-padding-top', clearance);
  });
}

test('landscape menu contains scrolling at the last row', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/projects/');
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    scrollTo({ top: 680, behavior: 'instant' });
  });
  await page.locator('.menu-toggle').press('Enter');
  const nav = page.locator('#main-nav');
  await nav.hover();
  const bottom = await nav.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop;
  });
  expect(bottom).toBeGreaterThan(0);
  const position = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 180);
  await page.mouse.wheel(0, -90);
  await expect.poll(() => nav.evaluate((el) => el.scrollTop)).toBeLessThan(bottom);
  expect(await page.evaluate(() => scrollY)).toBe(position);
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await page.mouse.wheel(0, 180);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(position);
});

test('reverse tabbing stays open on Menu and closes at the logo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/');
  const menu = page.locator('.menu-toggle');
  await menu.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(menu).toBeFocused();
  await expect(page.locator('#main-nav')).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.masthead .brand')).toBeFocused();
  await expect(page.locator('#main-nav')).toBeHidden();
});

test('search restores the visible navigation control after a breakpoint change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/');
  const menu = page.locator('.menu-toggle');
  const first = page.locator('#main-nav a').first();
  const dialog = page.locator('#search-dialog');
  await menu.press('Enter');
  await first.press('Control+k');
  await expect(dialog).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(menu).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(first).toBeFocused();
  await first.press('Control+k');
  await expect(dialog).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(first).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
});

test('search distinguishes an unfocused open menu from direct activation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/');
  const menu = page.locator('.menu-toggle');
  const search = page.locator('#search-toggle');
  const dialog = page.locator('#search-dialog');
  await menu.dispatchEvent('click');
  await expect(page.locator('#main-nav')).toBeVisible();
  await expect(page.locator('body')).toBeFocused();
  await page.keyboard.press('Meta+k');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.press('Enter');
  await search.dispatchEvent('click');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toBeFocused();
});

test('enlarged navigation labels wrap without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/reliquary-tc/benchmarks/');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.menu-toggle').press('Enter');
  const nav = page.locator('#main-nav');
  const footer = page.locator('.site-footer nav');
  await expect(nav).toBeVisible();
  await expect(footer.getByRole('link').nth(1)).toBeVisible();
  const columns = () =>
    footer.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(await columns()).toBe(2);
  await page.locator('#main-nav, .site-footer').evaluateAll((panels) => {
    for (const panel of panels) {
      if (!(panel instanceof HTMLElement)) throw new Error('Unexpected navigation panel');
      for (const token of ['--type-12', '--type-14', '--type-20']) {
        panel.style.setProperty(token, '32px');
      }
    }
  });
  expect(await columns()).toBe(1);
  for (const panel of [nav, footer, page.locator('html')]) {
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  }
});

test('desktop search returns to its original navigation link', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tools/');
  const first = page.locator('#main-nav a').first();
  await first.press('Control+k');
  await expect(page.locator('#search-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(first).toBeFocused();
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

  test('tabbing to inline mobile links preserves reading position', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.locator('.masthead .brand').focus();
    await page.evaluate(() => {
      scrollTo({ top: 900, behavior: 'instant' });
    });
    const first = page.locator('#main-nav > a:visible').first();
    await expect(first).toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(900);
  });

  test('the vault search bookmark lands on the static demo', async ({ page }) => {
    await page.goto('/reliquary-tc/#sample-vault-search');
    await expect(page.locator('#sample-vault-search')).toBeInViewport();
  });
});

test('the home directory anchor stays on Home and Browse all opens Projects', async ({ page }) => {
  await page.goto('/#projects');
  await expect(page.locator('#projects:target .guide-link')).toBeInViewport();
  await expect(page).toHaveURL('/#projects');
  await page.locator('#projects .section-heading a[href="/projects/"]').click();
  await expect(page.locator('#repo-filter')).toBeVisible();
});

test('the homepage header keeps its geometry across sections', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  const header = () =>
    page
      .locator('.brand, #main-nav, #search-toggle, .header-github, #theme-toggle')
      .evaluateAll((elements) =>
        elements.map((element) => {
          const { x, width, height } = element.getBoundingClientRect();
          return [x, width, height].map(Math.round);
        }),
      );
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const home = await header();
  for (const path of [
    '/projects/',
    '/reliquary-tc/',
    '/alexandria/try/',
    '/design/library/',
    '/changelog/',
  ]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(await header(), path).toEqual(home);
  }
});

test('the changelog carries the same release links as Home', async ({ page }) => {
  await page.goto('/');
  const releases = page.locator('.release-list a');
  const urls = await releases.evaluateAll((links) =>
    links.map((link) => link.getAttribute('href')),
  );
  await page.locator('main a[href="/changelog/"]').first().click();
  await expect(page).toHaveURL(/\/changelog\/$/);
  expect(
    await releases.evaluateAll((links) =>
      links.map((link) => link.getAttribute('href')).slice(0, 5),
    ),
  ).toEqual(urls);
});

test.describe('touch navigation', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('the playground leads to source topics, the project, and the guide', async ({ page }) => {
    await page.goto('/');
    await page.locator('.menu-toggle').tap();
    await page.locator('#main-nav a[href="/alexandria/try/"]').tap();
    const nav = page.getByRole('navigation', { name: 'Alexandria', exact: true });
    await nav.getByRole('link', { name: 'Source directory' }).tap();
    await expect(nav.locator('[aria-current]')).toHaveText('Source directory');
    await page.locator('.menu-toggle').tap();
    await expect(page.locator('#main-nav [aria-current]')).toHaveText('Source directory');
    await page.locator('.menu-toggle').tap();
    expect(
      await page
        .locator('table')
        .evaluateAll((tables) =>
          tables.every((table) => table.scrollWidth <= (table.parentElement?.clientWidth ?? 0)),
        ),
    ).toBe(true);
    await page.locator('#source-index a').last().tap();
    await expect(page.locator('section h2:target')).toBeInViewport();
    await page.locator('section:has(h2:target) .back').tap();
    await expect(page.locator('#source-index')).toBeInViewport();
    await nav.getByRole('link', { name: 'Project', exact: true }).tap();
    await expect(page).toHaveURL(/\/alexandria-mcp\/$/);
    await page.locator('footer .guide-link').tap();
    await expect(page.locator('#guide')).toBeVisible();
  });
});

for (const width of [320, 768, 1440]) {
  test(`shared navigation and pages fit a ${String(width)}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      '/',
      '/projects/',
      '/reliquary-tc/',
      '/agent-graph/',
      '/codecalc/',
      '/audio-forge/',
      '/alexandria-mcp/',
      '/changelog/',
      '/tools/',
      '/codecalc/try/',
      '/404',
      '/alexandria/try/',
      '/alexandria/sources/',
      '/design/library/',
    ]) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const intro = page.locator('.page-intro');
      if (await intro.count()) {
        const title = intro.getByRole('heading', { level: 1 });
        await expect(title).toHaveCSS('font-family', /Georgia/);
        await expect(title.locator('[aria-hidden="true"]')).toHaveText('.');
        const art = intro.locator('.emblem svg:last-child');
        await expect(art).toBeVisible();
        const [textBox, artBox] = await Promise.all([title.boundingBox(), art.boundingBox()]);
        expect(textBox && artBox && textBox.x + textBox.width <= artBox.x + 1, path).toBe(true);
      }
      const navigation = page.getByRole('navigation', { name: 'Main navigation' });
      const menu = page.getByRole('button', { name: 'Menu', exact: true });
      if (width <= 960) {
        const brand = await page.locator('.site-header .brand').boundingBox();
        const toggle = await menu.boundingBox();
        expect(
          brand && toggle && Math.abs(brand.y + brand.height / 2 - toggle.y - toggle.height / 2),
          path,
        ).toBeLessThan(2);
        await menu.click();
      }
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

test('recent commit IDs and dates share a row above their titles on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/reliquary-tc/');
  const row = page.getByRole('list', { name: 'Recent commits' }).getByRole('link').first();
  await expect(row).toBeVisible();
  const [sha, date, title] = await Promise.all(
    ['code', 'time', 'span'].map((selector) => row.locator(selector).boundingBox()),
  );
  if (!sha || !date || !title) throw new Error('Missing commit details');
  expect(Math.abs(sha.y - date.y)).toBeLessThan(5);
  expect(title.y).toBeGreaterThanOrEqual(Math.max(sha.y + sha.height, date.y + date.height) - 1);
  expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

for (const [route, title] of [
  ['/', 'The 40 Thieves'],
  ['/projects/', 'Projects'],
] as const) {
  test(`mobile 4G loads the header and editorial title and reuses the wordmark in the footer on ${route}`, async ({
    page,
  }) => {
    // Chromium chooses the native lazy-load distance using the effective network type.
    const client = await page.context().newCDPSession(page);
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 40,
      downloadThroughput: 1_500_000,
      uploadThroughput: 650_000,
      connectionType: 'cellular4g',
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const artwork: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (/^\/brand\/(Veil-Horizontal|Joined-Wordmark)-/.test(path)) artwork.push(path);
    });
    await page.goto(route);
    const marks = page.getByRole('img', { name: 'The 40 Thieves', exact: true });
    await expect(marks).toHaveCount(route === '/' ? 3 : 2);
    await marks.first().evaluate((image: HTMLImageElement) => image.decode());
    expect(artwork).toEqual(['/brand/Joined-Wordmark-Ivory.svg']);
    await expect(marks.last()).toHaveAttribute('loading', 'lazy');
    const heading = page.getByRole('heading', { level: 1 });
    if (route === '/') {
      const logo = heading.getByRole('img');
      await expect(logo).toHaveCSS('background-image', /obsidian-night-small\.webp/);
      await expect(logo).toBeInViewport();
      expect(
        await logo.evaluate(async (el) => {
          const image = new Image();
          image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
          await image.decode();
          return image.naturalWidth;
        }),
      ).toBe(540);
      await expect(
        page.getByText('I build open-source tools for coding agents.', { exact: true }),
      ).toBeVisible();
    } else {
      await expect(heading).toHaveCSS('font-family', /Georgia/);
      expect(
        await page
          .locator('.horizon .plate')
          .evaluate((el) => getComputedStyle(el, '::before').backgroundImage),
      ).toContain('summit-night-small.webp');
      await expect(page.locator('[data-station]')).toHaveCount(
        await page.locator('[data-project]').count(),
      );
    }
    await expect(heading).toHaveAccessibleName(title);
    await marks.last().scrollIntoViewIfNeeded();
    await marks.last().evaluate((image: HTMLImageElement) => image.decode());
    expect(artwork).toEqual(['/brand/Joined-Wordmark-Ivory.svg']);
    expect(
      await marks
        .and(page.locator('img'))
        .evaluateAll((images) =>
          images.every((image) => image instanceof HTMLImageElement && image.naturalWidth > 0),
        ),
    ).toBe(true);
    // The SVG header and editorial titles do not need the display font.
    expect(
      await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .some((entry) => entry.name.includes('/fonts/ThievesIncised-')),
      ),
    ).toBe(false);
    expect(
      await page.evaluate(async () => {
        const faces = await document.fonts.load('oblique 7deg 400 48px "Thieves Incised"');
        return faces.length;
      }),
    ).toBeGreaterThan(0);
  });
}

test('the vault draws its engraving without downloading a texture', async ({ page }) => {
  const requests = new Set<string>();
  page.on('request', (request) => requests.add(new URL(request.url()).pathname));
  await page.setViewportSize({ width: 800, height: 900 });
  await page.goto('/reliquary-tc/');
  const engraving = page.locator('.horizon path[stroke="url(#sand-ink)"]');
  await expect(engraving).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(requests.has('/brand/vault-420.webp')).toBe(true);
  expect([...requests].filter((path) => /^\/brand\/(glass-|silk-|vault-900)/.test(path))).toEqual(
    [],
  );
  await page.setViewportSize({ width: 801, height: 900 });
  await expect(engraving).toBeVisible();
  expect(requests.has('/brand/dune-cuts.webp')).toBe(false);
});

test('Reliquary keeps its dial and sample distinct during theme changes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/reliquary-tc/');
  await expect(page.locator('.stage h1')).toHaveCSS('font-family', /Georgia/);
  await expect(page.locator('.stage .chart .node')).toHaveCount(7);
  await expect(page.locator('.unlock')).toBeEnabled();
  for (const theme of ['light', 'dark']) {
    await page.locator('#theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.evaluate(() => document.activeViewTransition?.finished);
    await expect(page.locator('.dial .metal')).toHaveCSS(
      'background-image',
      theme === 'dark' ? /vault-900/ : /vault-light-900/,
    );
  }
  expect(errors).toEqual([]);
  await page.getByRole('button', { name: 'Open vault to explore sample notes' }).press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.unlock')).toBeFocused();
});

test('instrument labels retain a visible boundary in forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  for (const [path, selector] of [
    ['/reliquary-tc/', '.unlock span'],
    ['/agent-graph/', '.jump-label'],
  ]) {
    await page.goto(path);
    const label = page.locator(selector);
    await expect(label).toBeVisible();
    const border = await label.evaluate((el) => {
      const style = getComputedStyle(el, '::after');
      return [style.borderTopWidth, style.borderTopStyle, style.borderTopColor === style.color];
    });
    expect(border).toEqual(['1px', 'solid', true]);
  }
});

test('the Reliquary title and vault labels fit without overlap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/reliquary-tc/');
  const hero = page.locator('.hero');
  await hero.getByText('Graph', { exact: true }).click();
  for (const width of [320, 390, 801, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const problems = await hero.evaluate(async (section) => {
      await document.fonts.ready;
      const title = section.querySelector('h1');
      const graph = section.querySelector('.preview .graph svg[role="img"]');
      if (!title || !graph) throw new Error('Missing Reliquary title or graph');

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
    expect(problems, `Reliquary at ${String(width)}px`).toEqual([]);
  }
});

test('one alphabetical directory links to every listed repo and its Markdown page', async ({
  page,
}) => {
  const manifest = (await (await page.request.get('/manifest.json')).json()) as {
    projects: {
      slug: string;
      page: string | null;
      repo: string;
      release: { tag: string } | null;
    }[];
  };
  const projects = manifest.projects.filter((p) => p.page !== null);
  expect(projects.length).toBeGreaterThan(0);
  for (const url of ['/', '/projects/']) {
    await page.goto(url);
    await expect(page.locator('.hero, .memory, #handoff, [data-snippet]')).toHaveCount(0);
    expect(
      await page
        .locator('[data-project] > a')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
    ).toEqual(projects.map((p) => p.page).sort());
  }
  for (const p of projects) {
    const response = await page.goto('/' + p.slug + '/');
    expect(response?.status()).toBe(200);
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('#main-nav [aria-current]')).toHaveText('Projects');
    const header = page.locator('.project-head');
    if (p.release) {
      await expect(header.locator('.project-trail [href="#release"]')).toHaveAccessibleName(
        p.release.tag,
      );
    }
    await expect(header.getByRole('link', { name: 'Projects', exact: true })).toHaveAttribute(
      'href',
      '/projects/',
    );
    const broken = await header
      .locator('.actions a, .sections a')
      .evaluateAll((links) =>
        links
          .map((link) => link.getAttribute('href'))
          .filter(
            (href) => !href || (href.startsWith('#') && !document.getElementById(href.slice(1))),
          ),
      );
    expect(broken, p.slug).toEqual([]);
    await expect(page.locator('main a[href="' + p.repo + '"]').first()).toBeVisible();
    const md = await page.request.get('/' + p.slug + '.md');
    expect(md.status()).toBe(200);
    expect(await md.text()).toContain(p.repo);
  }
});
test('directory bearings follow the catalog, keyboard focus and search in either order', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/');
  const station = page.locator('[data-station="agent-graph"]');
  const needle = page.locator('.horizon .sight');
  const field = page.getByRole('searchbox', { name: 'Filter repositories' });
  const project = page.locator('#project-agent-graph .project-link');
  await project.focus();
  await expect(station).toHaveClass(/active/);
  const bearing = await needle.evaluate((el) => getComputedStyle(el).transform);
  await expect(needle).toHaveCSS('transition-duration', '0s');
  await page.locator('#project-codecalc .name').hover();
  await expect(page.locator('[data-station="codecalc"]')).toHaveClass(/active/);
  await page.mouse.move(0, 0);
  await expect(station).toHaveClass(/active/);
  await page.locator('#order').click();
  await project.hover();
  await expect(station).toHaveClass(/active/);
  await expect(needle).toHaveCSS('transform', bearing);
  const marker = project.locator('.row-bearing');
  await expect(marker).toBeInViewport();
  // CSSOM drops trailing zeroes from the catalog's two-decimal bearings.
  const angle = await station.getAttribute('data-angle');
  expect(angle).toMatch(/^-?\d+(?:\.\d+)?deg$/);
  await expect(marker).toHaveCSS('rotate', String(Number.parseFloat(angle ?? '')) + 'deg');
  await page.mouse.move(0, 0);
  await expect(marker).toHaveCount(0);
  await project.focus();
  await expect(marker).toBeInViewport();
  await field.fill('who edited a file');
  await expect(station).toHaveClass(/active/);
  await expect(page.locator('[data-station="codecalc"]')).toHaveClass(/dim/);
  await field.fill('zz-no-project');
  await expect(page.locator('[data-station].active')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filter' }).click();
  await expect(page.locator('[data-station].dim')).toHaveCount(0);
  await expect(field).toBeFocused();
});

test('only mouse input overrides keyboard bearings on a hybrid display', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto('/projects/');
  await page.locator('#project-agent-graph .project-link').focus();
  const row = page.locator('#project-codecalc');
  const mouse = { pointerType: 'mouse', pointerId: 5 };
  await row.dispatchEvent('pointerenter', mouse);
  const marker = page.locator('#project-agent-graph .row-bearing');
  await expect(marker).toBeVisible();
  await expect(marker).toHaveCSS('forced-color-adjust', 'none');
  await row.dispatchEvent('pointermove', mouse);
  await row.dispatchEvent('pointerleave', { pointerType: 'touch', pointerId: 6 });
  await expect(row.locator('.row-bearing')).toBeVisible();
  await row.dispatchEvent('pointerleave', mouse);
  await expect(marker).toBeVisible();
});

test('the directory tools can coexist without named details support', async ({ page }) => {
  await page.goto('/projects/');
  const tools = page.locator('.directory-meta details[name="directory-tools"]');
  await expect(tools).toHaveCount(2);
  await tools.evaluateAll((elements) => {
    for (const el of elements) el.removeAttribute('name');
  });
  await page.locator('#finder summary').click();
  await page.locator('#project-map > summary').click();
  const panel = page.locator('#finder .panel');
  const chart = page.locator('#project-map .chart');
  await expect(panel).toBeVisible();
  await expect(chart).toBeVisible();
  expect(await chart.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(
    await panel.evaluate((el) => el.getBoundingClientRect().bottom),
  );
});

test('project ordering stays reversible while filtering', async ({ page }) => {
  await page.goto('/projects/');
  const rows = page.locator('[data-project]:visible .name');
  const names = await rows.allTextContents();
  const filter = page.getByRole('searchbox', { name: 'Filter repositories' });
  const order = page.getByRole('button', { name: /A – Z/ });
  await order.press('Enter');
  await expect(rows).toHaveText([...names].reverse());
  await filter.fill('agent graph');
  await expect(page.locator('#project-agent-graph')).toBeVisible();
  await page.getByRole('button', { name: /Z – A/ }).press('Space');
  await filter.clear();
  await expect(rows).toHaveText(names);
});

test('the filter matches names and descriptions and can recover from no matches', async ({
  page,
}) => {
  await page.goto('/projects/');
  const field = page.getByRole('searchbox', { name: 'Filter repositories' });
  const entries = page.locator('[data-project]:visible');
  const total = await entries.count();
  await field.fill('agent graph');
  await expect(page.locator('#project-agent-graph')).toBeVisible();
  const summary = await page.locator('#project-agent-graph .summary').innerText();
  const phrase = summary.split(/\s+/).slice(0, 5).join(' ');
  expect('agent graph').not.toContain(phrase.toLowerCase());
  await field.fill(phrase);
  await expect(page.locator('#project-agent-graph')).toBeVisible();
  await field.fill('zz-no-project-here');
  await expect(entries).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filter' }).click();
  await expect(field).toBeFocused();
  await expect(entries).toHaveCount(total);
});
test('old vault links preserve sample and open the correct graph', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/projects/#sample-vault-search');
  await expect(page).toHaveURL(/\/reliquary-tc\/#sample-vault-search$/);
  await expect(page.locator('.branch.matched')).toHaveAttribute('data-term', 'vault search');
  await expect(page.locator('#sample-vault')).toBeInViewport();
  const poster = page.locator('link[rel=preload][as=image]');
  await expect(poster).toHaveCount(0);
  await page.goto('/projects/#sample-cold-brew');
  await expect(page.getByText('No match in this sample')).toBeVisible();
  await expect(poster).toHaveCount(0);
});
test('the old board and history links open demos on their own pages', async ({ page }) => {
  await page.goto('/projects/#handoff');
  await expect(page).toHaveURL(/\/caravanserai\/#demo$/);
  await expect(page.getByRole('button', { name: 'Start Add vault search' })).toBeEnabled();
  await page.goto('/projects/#history');
  await expect(page).toHaveURL(/\/agent-graph\/#demo$/);
  await expect(page.getByRole('tab', { name: 'theme.css' })).toBeEnabled();
});
test('the compact header leads to install without resetting the sample', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 890 });
  await page.goto('/reliquary-tc/#demo');
  await page.getByText('Recall', { exact: true }).click();
  await page.getByLabel('Sample search term').selectOption('pour over');
  await page.locator('#links').scrollIntoViewIfNeeded();
  await page.locator('.return-demo').click();
  await expect(page.locator('#install')).toBeInViewport();
  await expect(page.getByLabel('Sample search term')).toHaveValue('pour over');
});
test('the light directory supports keyboard navigation and old project bookmarks', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/');
  await page.locator('#theme-toggle').click();
  await page.locator('#project-caravanserai > a').press('Enter');
  await expect(page).toHaveURL(/\/caravanserai\/$/);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await page.goto('/#project-alexandria-mcp');
  await expect(page).toHaveURL(/\/projects\/#project-alexandria-mcp$/);
  await page.locator('#project-alexandria-mcp > a').press('Enter');
  await page.getByRole('link', { name: /Run a real search/ }).click();
  await expect(page).toHaveURL(/\/alexandria\/try\/$/);
});
test('keyboard users can skip shared navigation', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('the theme switch responds while page modules are still loading', async ({ page }) => {
  const scripts = Promise.withResolvers<undefined>();
  await page.route('**/_astro/*.js', async (route) => {
    await scripts.promise;
    await route.continue();
  });
  try {
    await page.goto('/projects/', { waitUntil: 'commit' });
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('#filter-label')).toBeHidden();
  } finally {
    scripts.resolve(undefined);
  }
  await expect(page.locator('#repo-filter')).toBeVisible();
});

test.describe('touch theme switch', () => {
  test.use({ hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });

  for (const width of [390, 1024]) {
    test(`two taps reach the switch during the theme change at ${String(width)}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/projects/');
      const toggle = page.getByRole('button', { name: 'Switch to light mode' });
      const box = await toggle.boundingBox();
      if (!box) throw new Error('Theme switch is missing');
      // A locator would wait for the overlay to leave. Tap the same screen point twice.
      const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await tap();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      await tap();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.reload();
      await expect(toggle).toBeVisible();
    });
  }
});

test('two theme switches before the next paint preserve the original theme', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects/');
  const saved = await page.locator('#theme-toggle').evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
    return localStorage.getItem('the40thieves.theme');
  });
  expect(saved).toBe('dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

for (const width of [390, 1280]) {
  test(`keyboard focus in the sticky header preserves reading position at ${String(width)}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const brand = page.locator('.masthead .brand');
    await brand.focus();
    await page.evaluate(() => {
      scrollTo({ top: 1250, behavior: 'instant' });
    });
    await expect(brand).toBeInViewport({ ratio: 1 });
    const top = await page.evaluate(() => scrollY);
    expect(top).toBeGreaterThan(500);

    const theme = page.locator('#theme-toggle');
    const navigation =
      width === 390
        ? [page.locator('.menu-toggle')]
        : await page.locator('#main-nav > a:visible').all();
    expect(navigation.length).toBeGreaterThan(0);
    const stops = [brand, ...navigation, page.locator('#search-toggle')];
    if (width === 1280) stops.push(page.locator('.header-github'));
    stops.push(theme);
    for (const stop of stops.slice(1)) {
      await page.keyboard.press('Tab');
      await expect(stop).toBeFocused();
      await expect(stop).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => scrollY)).toBe(top);
    }
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(theme).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(top);
    for (const stop of stops.slice(0, -1).reverse()) {
      await page.keyboard.press('Shift+Tab');
      await expect(stop).toBeFocused();
      expect(await page.evaluate(() => scrollY)).toBe(top);
    }
  });
}

test('theme choice updates the artwork and survives navigation and reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const light = page.getByRole('button', { name: 'Switch to light mode' });
  const dark = page.getByRole('button', { name: 'Switch to dark mode' });
  const marks = page.locator('.brand img, .footer-brand img');
  await expect(page.locator('.bezel')).toHaveCSS('background-image', /obsidian-night-small\.webp/);
  await expect(marks.first()).toHaveCSS('filter', 'none');
  await light.press('Enter');
  await expect(dark).toBeFocused();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 245, 239)');
  await expect(marks).toHaveCount(2);
  await expect(page.locator('.bezel')).toHaveCSS('background-image', /obsidian-day-small\.webp/);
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

test('each illustrated project links to its own example or first task by keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.goto('/projects/');
  const links = await page
    .locator('.project-link')
    .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')));
  expect(links).toContain('/agent-graph/');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const href of links) {
    if (!href || !plates[href.split('/')[1]]) continue;
    await page.goto(href);
    const instrument = page.locator('.stage .instrument');
    await expect(instrument).toBeVisible();
    await expect(instrument).toHaveAccessibleName(/\w/);
    await expect(instrument.locator('svg.project-artwork')).toBeVisible();
    await expect(instrument.locator('.jump-label svg.ui-icon')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    const id = (await page.locator('#demo').count()) ? '#demo' : '#first-task';
    await expect(instrument).toHaveAttribute('href', id);
    await instrument.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(id)).toBeInViewport();
    expect(new URL(page.url()).hash).toBe(id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  }
  expect(errors).toEqual([]);
});

test('project links open interactive demos on their own pages', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/projects/');
  await page.locator('#project-alexandria-mcp > a').click();
  await page.getByText('Medicine', { exact: true }).click();
  await expect(page.getByText('Sleep and memory')).toBeVisible();
  await page.goto('/projects/');
  await page.locator('#project-audio-forge > a').click();
  const gain = page.getByRole('slider', { name: 'Preview gain' });
  await gain.scrollIntoViewIfNeeded();
  await expect(gain).toBeInViewport();
  const signal = page.locator('[data-gain]');
  await expect(signal).toHaveAttribute('transform', 'scale(1 1)');
  await gain.press('ArrowLeft');
  await expect(signal).toHaveAttribute('transform', /^scale\(1 0\./);
  await expect(gain).toHaveAttribute('aria-valuetext', '-1 dB');
  await page.goto('/projects/');
  await page.locator('#project-codecalc > a').click();
  await page.getByRole('spinbutton', { name: 'Decimal' }).fill('255');
  await expect(page.locator('.conversion output')).toContainText('0xFF');
  await expect(page.locator('[data-hex]')).toHaveText('0xFF');
  await expect(page.locator('[data-bit][fill="url(#ruby)"]')).toHaveCount(8);
  await expect(page).toHaveURL(/\/codecalc\/$/);
  await page.getByRole('spinbutton', { name: 'Decimal' }).fill('65536');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('.conversion output')).toBeHidden();
  await expect(page.locator('[data-hex]')).toHaveText('—');
  await expect(page.locator('[data-bit][fill="url(#ruby)"]')).toHaveCount(0);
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

for (const width of [390, 1024, 1440]) {
  test(`Home and Projects have distinct destinations at ${String(width)}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const active = page.locator('#main-nav [aria-current]');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(active).toHaveText('Home');
    await expect(heading).toHaveAccessibleName('The 40 Thieves');
    await expect(heading).toBeInViewport();
    await expect(page.locator('#sample-vault')).toHaveCount(0);
    await page.getByRole('link', { name: 'Explore projects' }).click();
    await expect(page).toHaveURL(/\/projects\/$/);
    await expect(page.locator('#sample-vault')).toHaveCount(0);
    await expect(heading).toHaveText('Projects');
    await expect(active).toHaveText('Projects');
    if (width < 961) await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.locator('#main-nav').getByText('Home', { exact: true }).click();
    await expect(page).toHaveURL(new URL('/', page.url()).href);
    await expect(active).toHaveText('Home');
  });
}
