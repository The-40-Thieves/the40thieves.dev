// Run from apps/hub with node scripts/render-silk.ts and Playwright Chromium installed.
// Render the three translucent folds once. CSS moves them independently of the glass.
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const mobile of [false, true]) {
    for (const light of [false, true]) {
      const artwork = await page.evaluate(
        ({ mobile, light }) => {
          const canvas = document.createElement('canvas');
          const width = mobile ? 390 : 1440;
          const height = mobile ? 312 : 648;
          const scale = mobile || light ? 1.25 : 1;
          // The upper quarter of the landscape is always empty.
          const top = height / 4;
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round((height - top) * scale);
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Cannot render silk without a 2D context');
          ctx.scale(scale, scale);
          ctx.translate(0, -top);
          const start = mobile ? 0 : width * 0.31;
          ctx.beginPath();
          ctx.rect(start, 0, width, height);
          ctx.clip();
          const cloth = ctx.createLinearGradient(0, 0, width, 0);
          const edge = ctx.createLinearGradient(start, 0, width, 0);
          const surface = light
            ? ['#f5f2eb00', '#f5f2eb00', '#c3c7cb', '#fff5df', '#a9afb8']
            : ['#080a0d00', '#080a0d00', '#12161e', '#282222', '#0c1117'];
          const highlights = light
            ? ['#b5a38f00', '#95734c96', '#614224', '#a06825', '#77522e', '#475263']
            : ['#10121600', '#573f2760', '#dfb77d', '#fff2d7', '#bfa57e', '#f4e3be'];
          surface.forEach((color, i) => {
            cloth.addColorStop(i / (surface.length - 1), color);
          });
          highlights.forEach((color, i) => {
            edge.addColorStop(i / (highlights.length - 1), color);
          });
          ctx.fillStyle = cloth;
          // On ivory the bright thread needs a darker groove beneath it.
          const glint = ctx.createLinearGradient(start, 0, width, 0);
          glint.addColorStop(0, '#ffffff00');
          glint.addColorStop(0.4, '#fffcf5');
          glint.addColorStop(1, '#fff0ce');
          for (let layer = 0; layer < 3; layer++) {
            for (let j = 0; j < 48; j++) {
              const t = j / 48;
              const path = new Path2D();
              for (let i = 0; i <= 480; i++) {
                const x = i / 480;
                const y =
                  (mobile ? 0.685 : 0.714) +
                  layer * 0.109 +
                  (mobile ? 0.137 : 0.185) *
                    Math.cos((x - (mobile ? 0.5 : 0.73)) * 7.4 + t * 0.47 - layer * 0.24) +
                  0.042 * Math.sin(19 * x - 2 * t + layer) +
                  t * 0.24;
                path.lineTo(x * width, y * height);
              }
              if (j === 0) {
                const fold = new Path2D(path);
                fold.lineTo(width, height);
                fold.lineTo(0, height);
                ctx.globalAlpha = 1;
                ctx.fill(fold);
              }
              const highlight = light && j % 2 === 1;
              ctx.strokeStyle = highlight ? glint : edge;
              ctx.globalAlpha = light
                ? (1 - t) ** 1.5 * (j === 0 ? 1 : 0.84)
                : (1 - t) ** 2 * (j === 0 ? 1 : 0.52);
              ctx.lineWidth = j === 0 ? 1.7 : 0.67;
              ctx.stroke(path);
            }
          }
          return canvas.toDataURL('image/webp', light ? 0.9 : 0.94).split(',')[1];
        },
        { mobile, light },
      );
      const name = 'silk-' + (light ? 'day' : 'night') + (mobile ? '-mobile' : '');
      await writeFile(
        new URL('../public/brand/' + name + '.webp', import.meta.url),
        artwork,
        'base64',
      );
    }
  }
} finally {
  await browser.close();
}
