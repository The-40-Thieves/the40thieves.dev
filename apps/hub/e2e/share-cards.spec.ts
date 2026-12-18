import { expect, test } from '@playwright/test';

import { shareCard } from '../src/lib/share-cards.ts';

const editable = new Set([
  'alexandria-mcp',
  'audio-forge',
  'codecalc',
  'aetheris-rs',
  'deepmind-math-ds',
  'github',
  'homebrew-tap',
  'own-the-house',
  'suavecitos-soundboost-ai-toolkit',
  'the40thieves-dev',
]);

const routes = [...editable, 'alexandria/sources', 'alexandria/try', 'changelog', 'design/library'];

for (const route of routes) {
  test(`/${route}/ shares one image across Open Graph, Twitter and JSON-LD`, async ({ page }) => {
    await page.goto('/' + route + '/');
    const image = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(image).toMatch(
      /^https:\/\/res\.cloudinary\.com\/dlju18kt4\/image\/upload\/[^/]*w_1200,h_630,f_jpg/,
    );
    // Verify every fallback even when a project has an editor-selected image.
    const publicId = 'the40thieves/' + route + '/share';
    expect(shareCard('/' + route + '/')?.public_id).toBe(publicId);
    if (!editable.has(route) || process.env.HUB_SANITY_FIXTURE) {
      expect(image?.endsWith('/' + publicId)).toBe(true);
    }
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /\S/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      'content',
      'summary_large_image',
    );
    expect(await page.locator('meta[name="twitter:image"]').getAttribute('content')).toBe(image);
    const data = await page.locator('script[type="application/ld+json"]').innerText();
    expect(JSON.parse(data) as unknown).toMatchObject({ image });
  });
}
