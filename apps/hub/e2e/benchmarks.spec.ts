import { expect, test } from '@playwright/test';
for (const [slug, result] of [
  ['reliquary-tc', '96%'],
  ['alexandria-mcp', '95.5%'],
] as const) {
  test(slug + ' exposes all readings by keyboard without scripts', async ({ browser }) => {
    const p = await browser.newPage({
      javaScriptEnabled: false,
      viewport: { width: 320, height: 760 },
    });
    try {
      await p.goto('/' + slug + '/benchmarks/');
      const lens = p.locator('.lens');
      await lens.locator('summary').press('Enter');
      const options = lens.getByRole('radio');
      await p.keyboard.press('Tab');
      const values =
        slug === 'reliquary-tc' ? [result, '0.841', '822.6 notes/s'] : [result, '92.7%', '0.885'];
      for (const [idx, value] of values.entries()) {
        if (idx) await p.keyboard.press('ArrowRight');
        await expect(options.nth(idx)).toBeChecked();
        await expect(options.nth(idx)).toBeFocused();
        const label = lens.locator('label').nth(idx);
        await expect(label).toHaveCSS('outline-style', 'solid');
        await expect(label).toHaveCSS('outline-offset', '2px');
        const active = lens.locator('.reading-panel:visible');
        await expect(active).toHaveCount(1);
        await expect(active.locator('strong')).toHaveText(value);
        const previous = active.locator('.comparison');
        if (slug === 'reliquary-tc' && idx < 2) {
          await expect(previous).toContainText(value);
          await expect(previous).toContainText('Unchanged');
          await expect(previous.locator('a')).toHaveAttribute(
            'href',
            /4e97743970f16a311817e0b0d3de83e9295aa81c\/packages\/server\/eval\/perf\/baseline\.small\.json$/,
          );
        } else {
          await expect(previous).toHaveCount(0);
        }
        if (value.endsWith('notes/s')) {
          await expect(active.locator('meter')).toHaveCount(0);
          // Arrow navigation may still scroll the viewport. Measure both
          // edges in one layout pass after the readout font has loaded.
          const gap = await active.locator('.readout').evaluate(async (row) => {
            await document.fonts.ready;
            const valueBox = row.querySelector('strong')?.getBoundingClientRect();
            const caption = row.querySelector('span')?.getBoundingClientRect();
            if (!valueBox || !caption) throw new Error('Missing throughput readout');
            return caption.top - valueBox.bottom;
          });
          expect(gap).toBeGreaterThan(0);
        } else {
          const meter = active.locator('meter');
          await expect(meter).toHaveAttribute('max', value.endsWith('%') ? '100' : '1');
          await expect(meter).toHaveAttribute('value', String(parseFloat(value)));
        }
        expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      }
      await p.emulateMedia({ forcedColors: 'active' });
      await expect(p.locator('.score-scale line')).toHaveCSS('stroke-width', '4px');
      await p.keyboard.press('ArrowRight');
      await expect(options.first()).toBeChecked();
      await expect(lens.locator('.reading-panel:visible strong')).toHaveText(result);
      const range = lens.locator('.reading-panel:visible .scale');
      await expect(range.locator('svg')).toBeVisible();
      await expect(range.locator('span')).toHaveText(['0%', '50%', '100%']);
      await expect(range.locator('path').last()).toHaveCSS('stroke-width', '4px');
    } finally {
      await p.close();
    }
  });
  test(slug + ' keeps the unit with its score at tablet and zoom breakpoints', async ({ page }) => {
    await page.goto('/' + slug + '/benchmarks/');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const chart = page.locator('.score-scale');
    await expect(chart.locator('.graduations span')).toHaveText([
      '0%',
      '25%',
      '50%',
      '75%',
      '100%',
    ]);
    for (const width of [320, 390, 660, 661, 768, 1024, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      const reading = page.locator('article .reading strong');
      await expect(reading).toHaveText(result);
      const sameLine = await reading.evaluate((el) => {
        const unit = el.querySelector('span')?.getBoundingClientRect();
        if (!el.firstChild || !unit) return false;
        const range = document.createRange();
        range.selectNodeContents(el.firstChild);
        const digits = range.getBoundingClientRect();
        return (
          unit.left >= digits.right - 1 && unit.top < digits.bottom && unit.right <= innerWidth
        );
      });
      expect(sameLine, String(width)).toBe(true);
      const scale = await chart.evaluate((el) => {
        const track = el.querySelector('svg')?.getBoundingClientRect();
        const dot = el.querySelector('circle')?.getBoundingClientRect();
        if (!track || !dot) throw new Error('Missing score scale or marker');
        return {
          percent: ((dot.left + dot.width / 2 - track.left) * 100) / track.width,
          diameter: [dot.width, dot.height],
        };
      });
      expect(scale.percent).toBeCloseTo(parseFloat(result), 2);
      expect(scale.diameter).toEqual([8, 8]);
      const fineTicks = chart.locator('.fine').first();
      if (width > 660) await expect(fineTicks).toBeVisible();
      else await expect(fineTicks).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
  test(slug + ' keeps scale labels aligned with enlarged text on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/' + slug + '/benchmarks/');
    await page.evaluate(() => document.fonts.ready);
    const scale = page.locator('.graduations');
    for (const size of [16, 24]) {
      await scale.evaluate((el, px) => {
        el.style.fontSize = String(px) + 'px';
      }, size);
      const ticks = await scale.evaluate((el) => {
        const { left, width } = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll('span'))
          .filter((span) => getComputedStyle(span).visibility === 'visible')
          .map((span) => {
            const box = span.getBoundingClientRect();
            const pct = parseFloat(span.innerText);
            const x = pct === 0 ? box.left : pct === 100 ? box.right : box.left + box.width / 2;
            return {
              pct,
              position: ((x - left) * 100) / width,
              left: box.left,
              right: box.right,
              height: box.height,
            };
          });
      });
      expect(ticks.map((tick) => tick.pct)).toEqual(
        size === 16 ? [0, 25, 50, 75, 100] : [0, 50, 100],
      );
      for (const [i, tick] of ticks.entries()) {
        expect(tick.position).toBeCloseTo(tick.pct, 1);
        expect(tick.height).toBe(size * 1.5);
        if (i) expect(tick.left).toBeGreaterThan(ticks[i - 1].right);
      }
    }
  });
  test(
    slug + ' benchmark has a readable method and matching source links without scripts',
    async ({ browser }) => {
      const p = await browser.newPage({
        javaScriptEnabled: false,
        viewport: { width: 320, height: 760 },
      });
      try {
        const project = '/' + slug + '/';
        const path = project + 'benchmarks/';
        await p.goto(project);
        await p.locator('a[href="' + path + '"]').click();
        await expect(p).toHaveURL(new RegExp(path + '$'));
        await expect(p.locator('article .reading strong')).toHaveText(result);
        expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
        const md = project + 'benchmarks.md';
        await expect(p.locator('link[rel="alternate"][type="text/markdown"]')).toHaveAttribute(
          'href',
          new RegExp(md + '$'),
        );
        const twin = await p.request.get(md);
        expect(twin.ok()).toBe(true);
        const body = await twin.text();
        expect(body).toContain(result);
        expect(body).toContain(await p.locator('article code').innerText());
        const links = await p
          .locator('article ul a')
          .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')));
        expect(links.length).toBeGreaterThanOrEqual(2);
        for (const href of links) {
          expect(href).toMatch(new RegExp('/' + slug + '/blob/[0-9a-f]{40}/'));
          expect(body).toContain('(' + String(href) + ')');
        }
        await p.locator('article .back').click();
        await expect(p).toHaveURL(new RegExp(project + '$'));
      } finally {
        await p.close();
      }
    },
  );
}
