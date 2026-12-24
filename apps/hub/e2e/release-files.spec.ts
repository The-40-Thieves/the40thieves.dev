import { test, expect } from '@playwright/test';

function normalizeLink(href: string) {
  return href.replaceAll('(', '%28').replaceAll(')', '%29');
}

test('release groups open without scripts and have matching Markdown links', async ({
  browser,
}) => {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 780 },
  });
  try {
    for (const slug of ['codecalc', 'reliquary-tc', 'alexandria-mcp']) {
      await page.goto('/' + slug + '/');
      const section = page.locator('section[aria-labelledby="release"]');
      const all = section.locator('.all');
      const base = 'https://github.com/The-40-Thieves/' + slug + '/releases/';
      const tag = await section.locator('header a').innerText();
      const release = base + 'tag/' + encodeURIComponent(tag);
      await expect(all).toHaveAttribute('href', release);
      await expect(section.locator('header a')).toHaveAttribute('href', release);
      const twin = await page.request.get('/' + slug + '.md');
      expect(twin.ok()).toBe(true);
      const md =
        (await twin.text())
          .split('## Latest release\n')
          .at(-1)
          ?.split('> Release notes as written')[0] ?? '';
      expect(md.split('\n')).toContain('[All files on GitHub](' + release + ')');
      const published = Array.from(
        md.matchAll(/^- [^:\n]+: \[.*\]\((https:\/\/[^\s]+)\)$/gm),
        (m) => normalizeLink(m[1]),
      );
      const rendered: string[] = [];
      const groups = section.locator('details');
      expect(await groups.count()).toBeGreaterThan(0);
      for (const group of await groups.all()) {
        const summary = group.locator('summary');
        const files = group.locator('li a');
        await summary.press('Enter');
        await expect(files.first()).toBeVisible();
        await expect(summary.locator('span')).toHaveText(String(await files.count()));
        for (const link of await files.evaluateAll((links) =>
          links.map((link) => link.getAttribute('href') ?? ''),
        )) {
          expect(link.startsWith(base + 'download/' + encodeURIComponent(tag) + '/')).toBe(true);
          rendered.push(normalizeLink(link));
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      }
      expect(rendered.sort()).toEqual(published.sort());
    }
  } finally {
    await page.close();
  }
});
