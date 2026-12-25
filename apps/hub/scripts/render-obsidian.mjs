// Run from apps/hub with the local Astro dev server on port 4399.
// Render exactly the initial WebGL pose, including the transparent background.
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.route('http://127.0.0.1:4399/poster', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas style="width:1024px"></canvas>' }),
  );
  await page.goto('http://127.0.0.1:4399/poster');
  const images = await page.evaluate(async () => {
    const { createInstrument } = await import('/src/lib/obsidian.ts');
    const canvas = document.querySelector('canvas');
    const instrument = await createInstrument(canvas, new AbortController().signal);
    const images = ['dark', 'light'].flatMap((theme) => {
      document.documentElement.dataset.theme = theme;
      return [1024, 540].map((size) => {
        canvas.style.width = size + 'px';
        instrument.resize();
        instrument.render(0, 0, 0, 1.12);
        return canvas.toDataURL('image/webp', 0.875).split(',')[1];
      });
    });
    instrument.dispose();
    return images;
  });
  for (const [i, theme] of ['night', 'night-small', 'day', 'day-small'].entries()) {
    await writeFile('public/brand/obsidian-' + theme + '.webp', Buffer.from(images[i], 'base64'));
  }
} finally {
  await browser.close();
}
