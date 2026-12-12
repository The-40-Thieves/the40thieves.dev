// Render the local built site's demos. No external requests or uploads.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../dist/client', import.meta.url));
const out = fileURLToPath(new URL('../../../test-results/media', import.meta.url));
await mkdir(out, { recursive: true });
const demos = [
  [
    'reliquary-tc',
    'Reliquary-TC',
    'Vault memory',
    'Find a saved note in a new session.',
    '/reliquary-tc/',
    '.memory',
  ],
  [
    'agent-graph',
    'Agent Graph',
    'File history',
    'Trace edits across coding agents.',
    '/agent-graph/',
    '[aria-label="Sample file history"]',
  ],
  [
    'caravanserai',
    'Caravanserai',
    'Task board',
    'Follow a task from ready to done.',
    '/',
    '.board-preview .tool-panel',
  ],
];
const browser = await chromium.launch();
try {
  for (const [slug, name, category, copy, route, selector] of demos) {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    });
    await page.route('**/*', async (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== 'http://localhost') return r.abort();
      const file = resolve(root, '.' + u.pathname + (u.pathname.endsWith('/') ? 'index.html' : ''));
      if (!file.startsWith(root + sep)) return r.abort();
      try {
        await r.fulfill({ path: file });
      } catch {
        await r.abort();
      }
    });
    await page.goto('http://localhost' + route);
    if (slug === 'caravanserai') {
      await page.getByText('Preview the task board').click();
      await page.getByRole('button', { name: 'Start Add vault search' }).scrollIntoViewIfNeeded();
      await page.waitForSelector('.board-preview button:enabled');
    }
    const panel = page.locator(selector);
    await panel.scrollIntoViewIfNeeded();
    if (slug === 'agent-graph') await page.waitForSelector('#demo astro-island:not([ssr])');
    await page.evaluate(() => document.fonts.ready);
    // Confine the capture to the publicly documented demo and local brand assets.
    await panel.evaluate(
      (el, { name, category, copy, slug }) => {
        const block = el.cloneNode(true);
        document.body.replaceChildren();
        const style = (el, props) => Object.assign(el.style, props);
        style(document.body, {
          background: 'radial-gradient(ellipse at 78% 46%,#222730 0%,#0e1014 46%,#08090b 79%)',
          overflow: 'hidden',
          height: '100vh',
          width: '100vw',
        });
        const insert = (tag, text, props) => {
          const e = document.createElement(tag);
          e.textContent = text;
          style(e, { position: 'absolute', ...props });
          document.body.append(e);
          return e;
        };
        const logo = insert('img', '', { left: '52px', top: '40px', width: '250px' });
        logo.src = '/brand/Veil-Horizontal-Ivory.svg';
        insert('div', '', {
          left: '60px',
          top: '222px',
          width: '40px',
          height: '3px',
          background: '#d33740',
        });
        insert('div', category.toUpperCase(), {
          left: '117px',
          top: '214px',
          color: 'var(--accent)',
          font: '14px/20px Consolas,monospace',
          letterSpacing: '2px',
        });
        const title = insert('h1', name, {
          left: '58px',
          top: '254px',
          fontFamily: 'var(--display)',
          fontSize: slug === 'caravanserai' ? '46px' : '49px',
          fontWeight: '500',
          fontStyle: 'oblique 7deg',
          lineHeight: 1.18,
        });
        if (slug === 'reliquary-tc') {
          title.textContent = 'Reliquary';
          const suffix = document.createElement('span');
          suffix.textContent = '-TC';
          suffix.style.color = 'var(--accent)';
          title.append(suffix);
        }
        insert('p', copy, {
          left: '60px',
          top: '336px',
          fontSize: '27px',
          lineHeight: '1.4',
          width: '358px',
          textWrap: 'balance',
          letterSpacing: '-.6px',
          color: 'var(--intro)',
        });
        insert('div', 'the40thieves.dev', {
          left: '60px',
          bottom: '46px',
          font: '15px Consolas,monospace',
          color: 'var(--muted)',
        });
        const frame = insert('div', '', {
          right: '52px',
          width: '620px',
          top: '50%',
          transform: 'translateY(-50%)',
          boxShadow: '0 26px 65px #0006',
        });
        frame.append(block);
        if (slug === 'caravanserai') frame.style.width = '642px';
        if (slug === 'agent-graph') block.querySelectorAll('[hidden]').forEach((n) => n.remove());
        return Promise.all([logo.decode(), document.fonts.ready]).then(() => undefined);
      },
      { name, category, copy, slug },
    );
    await page.evaluate(() => document.fonts.ready);
    const block = page.locator('body > div:last-child > :first-child');
    await page.screenshot({ path: resolve(out, slug + '-share.png') });
    await block.screenshot({ path: resolve(out, slug + '-preview.png') });
    if (slug === 'reliquary-tc' && process.argv.includes('--frames')) {
      const dir = resolve(out, 'frames');
      await mkdir(dir, { recursive: true });
      const cursor = await page.evaluateHandle(() => {
        const c = document.createElement('span');
        Object.assign(c.style, {
          position: 'fixed',
          border: '2px solid #e9c47d',
          width: '22px',
          height: '22px',
          borderRadius: '50%',
          pointerEvents: 'none',
          boxShadow: '0 0 0 4px #0e0f1188',
          transform: 'translate(-50%,-50%)',
          zIndex: 10,
          background: '#e9c47d22',
        });
        document.body.append(c);
        return c;
      });
      let index = 0;
      async function frame(x, y, down = false) {
        await cursor.evaluate(
          (c, p) => {
            c.style.left = p.x + 'px';
            c.style.top = p.y + 'px';
            c.style.background = p.down ? '#e9c47d' : '#e9c47d22';
            c.style.opacity = p.x < 0 ? '0' : '1';
          },
          { x, y, down },
        );
        const file = resolve(dir, String(index++).padStart(3, '0') + '.png');
        await page.screenshot({ path: file, scale: 'css' });
        return file;
      }
      let sequence = '';
      async function hold(x, y, seconds, down) {
        const file = await frame(x, y, down);
        sequence += "file '" + file.split(sep).at(-1) + "'\nduration " + seconds + '\n';
      }
      let start = [829, 346];
      await hold(-100, -100, 1.5);
      for (const view of ['Note', 'Recall', 'Graph']) {
        const label = page.locator('.views label').filter({ hasText: view });
        const b = await label.boundingBox();
        const end = [b.x + b.width / 2, b.y + b.height - 4];
        for (let i = 0; i < 18; i++) {
          const t = (1 - Math.cos((Math.PI * i) / 17)) / 2;
          await hold(start[0] + t * (end[0] - start[0]), start[1] + t * (end[1] - start[1]), 0.04);
        }
        await label.click();
        await page.mouse.move(0, 0);
        if (!(await label.locator('input').isChecked())) throw Error('Failed to select ' + view);
        await hold(...end, 0.16, true);
        await hold(-100, -100, view === 'Graph' ? 1.6 : 3.4);
        start = end;
      }
      await writeFile(
        resolve(dir, 'timeline.txt'),
        sequence + sequence.trim().split('\n').at(-2) + '\n',
      );
    }
    await page.close();
  }
} finally {
  await browser.close();
}
