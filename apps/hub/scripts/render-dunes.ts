// From the hub directory, run pnpm exec playwright install chromium first, then node scripts/render-dunes.ts.
// Render just the immutable engraved lines. The theme supplies the color at paint time.
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { cut } from '../src/lib/dunes.ts';

const lines = Array.from({ length: 40 }, (_, i) => cut((i / 40) ** 1.12)).join('');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const mask = await page.evaluate(async (paths) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="260" viewBox="0 0 1600 260">
      <defs><linearGradient id="sand-ink" x2=".12" y2="1">
        <stop stop-color="currentColor" stop-opacity=".95" />
        <stop offset=".48" stop-color="currentColor" stop-opacity=".52" />
        <stop offset="1" stop-color="currentColor" stop-opacity=".08" />
      </linearGradient></defs>
      <path d="${paths}" fill="none" stroke="url(#sand-ink)" stroke-width=".95"/>
    </svg>`;
    const engraving = new Image();
    engraving.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
    await engraving.decode();
    const canvas = document.createElement('canvas');
    canvas.width = engraving.width;
    canvas.height = engraving.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Cannot render the dune mask without a 2D context');
    context.drawImage(engraving, 0, 0);
    return canvas.toDataURL('image/webp').split(',')[1];
  }, lines);
  await writeFile(new URL('../public/brand/dune-cuts.webp', import.meta.url), mask, 'base64');
} finally {
  await browser.close();
}
