// Run once from apps/hub with node scripts/render-stock.ts. No canvas work runs on the site.
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const stock = await page.evaluate(() => {
    const size = 224;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('A 2D canvas is required');
    let seed = 4031;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Wrap the pulp at both edges so the texture can repeat without a seam.
    const pulp = new Float32Array(size * size);
    for (const span of [32, 8, 3.5, 1]) {
      const count = size / span;
      const grid = Float32Array.from({ length: count * count }, () => random() - 0.5);
      const at = (x: number, y: number) => grid[(y % count) * count + (x % count)];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = Math.floor(x / span),
            v = Math.floor(y / span);
          const dx = x / span - u,
            dy = y / span - v;
          const top = at(u, v) * (1 - dx) + at(u + 1, v) * dx;
          const bottom = at(u, v + 1) * (1 - dx) + at(u + 1, v + 1) * dx;
          pulp[y * size + x] += (top * (1 - dy) + bottom * dy) * (span === 1 ? 164 : 53);
        }
      }
    }
    const pixels = ctx.createImageData(size, size);
    pulp.forEach((value, i) => {
      pixels.data.fill(102 + value, i * 4, i * 4 + 3);
      pixels.data[i * 4 + 3] = 255;
    });
    ctx.putImageData(pixels, 0, 0);
    // Broken, slightly curved fibres catch the light in either palette.
    for (let i = 0; i < 980; i++) {
      const x = random() * size,
        y = random() * size;
      const angle = random() * Math.PI * 2,
        length = 1 + random() ** 4 * 11;
      const dx = Math.cos(angle) * length,
        dy = Math.sin(angle) * length;
      ctx.strokeStyle = random() > 0.45 ? '#fff' : '#000';
      ctx.lineWidth = 0.4 + random() * 0.85;
      ctx.globalAlpha = 0.32 + random() * 0.66;
      for (const ox of [0, x < size / 2 ? size : -size]) {
        for (const oy of [0, y < size / 2 ? size : -size]) {
          ctx.beginPath();
          ctx.moveTo(x + ox, y + oy);
          ctx.quadraticCurveTo(
            x + ox + dx * 0.5 - dy * 0.14,
            y + oy + dy * 0.5 + dx * 0.14,
            x + ox + dx,
            y + oy + dy,
          );
          ctx.stroke();
        }
      }
    }
    return canvas.toDataURL('image/webp', 0.63).split(',')[1];
  });
  await writeFile(new URL('../public/brand/stock.webp', import.meta.url), stock, 'base64');
} finally {
  await browser.close();
}
