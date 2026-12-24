import { expect, test } from '@playwright/test';
for (const [slug, result] of [
  ['reliquary-tc', '96%'],
  ['alexandria-mcp', '95.5%'],
] as const) {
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
