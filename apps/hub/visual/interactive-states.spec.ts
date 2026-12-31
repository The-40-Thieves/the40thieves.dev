import { expect, test } from '@playwright/test';
import type { Destination } from '../src/pages/search.json.ts';

// Keep the same three destinations in the focus comparison as the catalog grows.
const searchItems: Destination[] = [
  {
    title: 'Agent Graph',
    slug: 'agent-graph',
    kind: 'Project',
    href: '/agent-graph/',
    text: 'Follow a file across coding sessions. See which agents read it, which changed it and where those edits landed in Git.',
    actions: [
      { label: 'Try the demo', href: '/agent-graph/#demo' },
      { label: 'Install', href: '/agent-graph/#install' },
    ],
  },
  { title: 'Install agent-graph', kind: 'Setup', href: '/agent-graph/#install' },
  { title: 'Agent Graph · Try the demo', kind: 'Demo', href: '/agent-graph/#demo' },
];

for (const theme of ['dark', 'light']) {
  for (const width of [390, 1280]) {
    test.describe(theme + ' at ' + String(width) + 'px', () => {
      test.use({ viewport: { width, height: 900 } });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((name) => {
          localStorage.setItem('the40thieves.theme', name);
        }, theme);
      });

      if (width === 390) {
        test('mobile menu distinguishes keyboard focus from the current page', async ({ page }) => {
          await page.goto('/tools/');
          await page.locator('.menu-toggle').press('Enter');
          // The two strokes rotate independently to form the close mark.
          const strokes = page.locator('.menu-toggle svg path');
          await expect(strokes).toHaveCount(2);
          await expect
            .poll(() =>
              strokes.evaluateAll((paths) =>
                paths.map((path) => {
                  const transform = getComputedStyle(path).transform;
                  return transform === 'none' ? 0 : Math.sign(new DOMMatrix(transform).b);
                }),
              ),
            )
            .toEqual([1, -1]);
          await page.keyboard.press('Tab');
          const nav = page.locator('#main-nav');
          await expect(nav.getByRole('link').first()).toBeFocused();
          await page.evaluate(() => document.fonts.ready);
          await expect(nav).toHaveScreenshot(`menu-focus-${theme}.png`);
        });
      }

      test('the directory keeps search visible and restores focus after clearing', async ({
        page,
      }) => {
        await page.goto('/#projects');
        await page.evaluate(() => document.fonts.ready);
        const directory = page.locator('#projects');
        const filter = directory.locator('#repo-filter');
        const total = await directory.locator('[data-project]').count();
        // Include the outer focus outline at the right edge of the phone layout.
        const capture = async (state: string) => {
          const box = await directory.boundingBox();
          if (!box) throw new Error('Missing directory');
          const clip = { ...box, x: box.x - 8, width: box.width + 16 };
          await expect(page).toHaveScreenshot(`${state}-${theme}-${String(width)}.png`, { clip });
        };
        await filter.fill('file history');
        await expect(directory.locator('[data-project]:visible')).toHaveAttribute(
          'data-project',
          'agent-graph',
        );
        await expect(filter).toBeInViewport({ ratio: 1 });
        await capture('filtered');

        await filter.fill('file history xyz');
        const clear = directory.getByRole('button', { name: 'Clear filter' });
        // Pass Project guide and Browse all. Hidden results must leave the tab order.
        await filter.press('Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(clear).toBeFocused();
        await expect(clear).toBeInViewport({ ratio: 1 });
        await capture('no-results');
        await page.keyboard.press('Enter');
        await expect(filter).toBeFocused();
        await expect(filter).toHaveValue('');
        await expect(directory.locator('[data-project]:visible')).toHaveCount(total);
      });

      test('enhanced search keeps focus and selection distinct', async ({ page }) => {
        await page.route('**/search.json', (route) => route.fulfill({ json: searchItems }));
        await page.goto('/');
        await page.keyboard.press('Control+k');
        const search = page.locator('#search-dialog');
        const input = search.getByRole('combobox');
        await input.fill('ag');
        await expect(input).toBeFocused();
        await expect(search.locator('[data-slot="input-group"]')).toHaveCSS('outline-width', '3px');
        const options = search.getByRole('option');
        const first = options.first();
        const second = options.nth(1);
        await expect(first).toHaveAttribute('aria-selected', 'true');
        await expect(first).toHaveCSS('box-shadow', /-5px/);
        const preview = search.locator('.destination-preview');
        await expect(preview.locator('a svg').first()).toBeVisible();
        if (width === 390) await expect(preview.locator(':scope > svg')).toBeHidden();
        await page.evaluate(() => document.fonts.ready);
        await expect(search).toHaveScreenshot(`search-focus-${theme}-${String(width)}.png`);
        await input.press('ArrowDown');
        await expect(second).toHaveAttribute('aria-selected', 'true');
        await expect(second).toHaveCSS('box-shadow', /-5px/);
        await expect(first).toHaveAttribute('aria-selected', 'false');
        await expect(first).not.toHaveCSS('box-shadow', /-5px/);
        await expect(input).toBeFocused();
        if (width === 390) {
          await page.setViewportSize({ width: 320, height: 140 });
          await input.press('ArrowUp');
          await expect(first).toBeInViewport({ ratio: 1 });
          await input.press('ArrowDown');
          await expect(second).toHaveAttribute('aria-selected', 'true');
          await expect(second).toBeInViewport({ ratio: 1 });
          await expect(input).toBeInViewport({ ratio: 1 });
          await expect(search).toHaveScreenshot(`search-short-${theme}.png`);
        }
      });

      test('project-only search stays usable without the catalog', async ({ page }) => {
        await page.route('**/search.json', (route) => route.fulfill({ status: 503 }));
        await page.goto('/');
        await page.keyboard.press('Control+k');
        const search = page.locator('#search-dialog');
        await expect(search.getByText(/Project search only/)).toBeVisible();
        await expect(search.locator('#early-search')).toBeFocused();
        const muted = await search
          .locator('[data-message]')
          .evaluate((el) => getComputedStyle(el).color);
        const placeholder = (selector: string) =>
          search.locator(selector).evaluate((el) => {
            const style = getComputedStyle(el, '::placeholder');
            return [style.color, style.opacity];
          });
        await expect(placeholder('#early-search')).resolves.toEqual([muted, '1']);
        await page.evaluate(() => document.fonts.ready);
        await expect(search).toHaveScreenshot(`quick-search-${theme}-${String(width)}.png`);
        await search.locator('#early-search').fill('agent graph');
        await search.getByRole('link', { name: 'Agent Graph' }).click();
        await expect(page).toHaveURL(/\/agent-graph\/$/);
        await page.unroute('**/search.json');
        await expect(page.locator('#search-toggle')).toBeVisible();
        await page.keyboard.press('Control+k');
        await expect(search.locator('[cmdk-input]')).toBeFocused();
        await expect(placeholder('[cmdk-input]')).resolves.toEqual([muted, '1']);
      });

      test('the research stack shows keyboard focus and the configuration', async ({ page }) => {
        // Leave room below the sticky header for the status message and panel edge.
        if (width === 1280) await page.setViewportSize({ width, height: 1100 });
        await page.goto('/tools/');
        const builder = page.locator('#builder');
        const preset = builder.getByRole('button', { name: 'Try a research stack' });
        await expect(preset).toBeEnabled();
        await preset.press('Enter');
        await expect(builder.getByRole('combobox')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(builder.getByRole('button', { name: 'Remove Alexandria MCP' })).toBeFocused();
        await page.evaluate(() => document.fonts.ready);
        await expect(builder).toHaveScreenshot(`research-stack-${theme}-${String(width)}.png`);
      });

      test('Alexandria keeps keyboard focus on the selected model provider', async ({ page }) => {
        await page.goto('/alexandria/try/');
        await page.getByText('Optional keys').click();
        const group = page.getByRole('group', { name: 'Model provider' });
        const first = group.getByRole('radio', { name: 'Anthropic' });
        await expect(first).toBeEnabled();
        await first.press('ArrowRight');
        const active = group.getByRole('radio', { name: 'OpenAI' });
        await expect(active).toBeChecked();
        await expect(active).toBeFocused();
        await page.evaluate(() => document.fonts.ready);
        await group.evaluate((el) => {
          el.scrollIntoView({ block: 'center', behavior: 'instant' });
        });
        await expect(group).toBeInViewport({ ratio: 1 });
        await expect(group).toHaveScreenshot(`model-provider-${theme}-${String(width)}.png`);
      });

      test.describe('Alexandria source status', () => {
        test.use({ locale: 'en-US', timezoneId: 'UTC' });
        test('a rate limit leaves the other counts readable', async ({ page }) => {
          await page.clock.setFixedTime(new Date('2026-12-28T12:00:00Z'));
          const headers = { 'access-control-allow-origin': '*' };
          await page.route('https://api.openalex.org/**', (route) =>
            route.fulfill({
              status: 429,
              headers: {
                ...headers,
                'access-control-expose-headers': 'retry-after',
                'retry-after': '32',
              },
              json: {},
            }),
          );
          await page.route('https://api.crossref.org/**', (route) =>
            route.fulfill({
              headers,
              json: { message: { items: [{ DOI: '10.1000/test', title: ['Available paper'] }] } },
            }),
          );
          await page.route('https://www.ebi.ac.uk/**', (route) =>
            route.fulfill({ headers, json: { resultList: { result: [] } } }),
          );
          await page.goto('/alexandria/try/');
          await page.locator('summary').filter({ hasText: 'Sources' }).click();
          await page.getByRole('button', { name: 'Use only direct sources' }).click();
          await page.getByLabel('Question or keywords').fill('open access');
          await page.getByRole('button', { name: 'Search', exact: true }).click();
          const list = page
            .locator('ul[aria-live="polite"]')
            .filter({ has: page.locator('[data-source="openalex"]') });
          await expect(list.locator('time')).toHaveAttribute(
            'datetime',
            '2026-12-28T12:00:32.000Z',
          );
          await expect(list.locator('[data-state="ok"]')).toHaveCount(2);
          await page.evaluate(() => document.fonts.ready);
          await expect(list).toHaveScreenshot(`sources-limited-${theme}-${String(width)}.png`);
        });
      });

      test('open benchmark panels show the selected units and range', async ({ page }) => {
        for (const slug of ['alexandria-mcp', 'reliquary-tc']) {
          await page.goto('/' + slug + '/benchmarks/');
          await page.evaluate(() => document.fonts.ready);
          await expect(page.locator('.score-scale')).toHaveScreenshot(
            `score-${slug}-${theme}-${String(width)}.png`,
          );
          const lens = page.locator('.lens');
          await lens.locator('summary').press('Enter');
          const options = lens.getByRole('radio');
          await options.first().focus();
          await page.keyboard.press('ArrowRight');
          await expect(options.nth(1)).toBeChecked();
          await expect(lens.locator('.reading-panel:visible .scale')).toBeVisible();
          await lens.evaluate((el) => {
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
          });
          await page.evaluate(() => document.fonts.ready);
          await expect(lens).toHaveScreenshot(`measure-${slug}-${theme}-${String(width)}.png`);
          if (slug !== 'reliquary-tc') continue;

          await page.keyboard.press('ArrowRight');
          const rate = lens.getByRole('radio', { name: 'Indexing rate' });
          await expect(rate).toBeChecked();
          await expect(rate).toBeFocused();
          const panel = lens.getByRole('group', { name: 'Indexing rate' });
          await expect(panel.locator('strong')).toContainText('notes/s');
          await expect(panel.locator('.scale, meter')).toHaveCount(0);
          await expect(panel.locator('.baseline')).toContainText('host calibration');
          // The focused last label draws outside the lens. Include the full
          // outline and a little background so a clipped ring is visible.
          for (const size of width === 390 ? [390, 320] : [width]) {
            await page.setViewportSize({ width: size, height: 900 });
            await lens.evaluate((el) => {
              el.scrollIntoView({ block: 'center', behavior: 'instant' });
            });
            await expect(lens).toBeInViewport({ ratio: 1 });
            const box = await lens.boundingBox();
            if (!box) throw new Error('Missing measurement panel');
            const margin = 8;
            const clip = {
              x: Math.floor(box.x) - margin,
              y: Math.floor(box.y) - margin,
              width: Math.ceil(box.width) + 2 * margin,
              height: Math.ceil(box.height) + 2 * margin,
            };
            expect(clip.x).toBeGreaterThanOrEqual(0);
            expect(clip.x + clip.width).toBeLessThanOrEqual(size);
            await expect(page).toHaveScreenshot(`indexing-${theme}-${String(size)}.png`, { clip });
          }
        }
      });
    });
  }
}
