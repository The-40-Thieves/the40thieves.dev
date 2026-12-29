import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const path = '/reliquary-tc/#search-dial';
test('the built arrival cue is still visible midway through its 340 ms duration', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(path);
  const deploy = page.locator('#search-dial [data-query="Deploy"]');
  await expect(deploy).toBeEnabled();
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await deploy.press('Enter');
  const opacity = () => deploy.evaluate((el) => el.style.opacity);
  await expect.poll(opacity).not.toBe('');
  await page.clock.runFor(170);
  expect(await opacity()).not.toBe('');
  await page.clock.runFor(250);
  expect(await opacity()).toBe('');
  await expect(deploy).toBeFocused();
});

test('a second selection and reduced motion cancel unfinished feedback without losing focus', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(path);
  const dial = page.locator('#search-dial');
  const first = dial.locator('[data-query="Deploy"]');
  const next = dial.locator('[data-query="Guide"]');
  // Extend the duration to keep the cue observable even on a busy runner.
  await dial.evaluate((el) => {
    el.style.setProperty('--motion-arrival', '5000ms');
  });
  await expect(first).toBeEnabled();
  await first.press('Enter');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => first.evaluate((el) => el.style.opacity)).not.toBe('');
  await next.press('Enter');
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute('aria-pressed', 'true');
  await expect(dial.getByRole('searchbox')).toHaveValue('Guide');
  await expect.poll(() => first.evaluate((el) => el.style.opacity)).toBe('');
  await expect.poll(() => next.evaluate((el) => el.style.opacity)).not.toBe('');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => next.evaluate((el) => el.style.opacity)).toBe('');
  await expect(next).toBeFocused();
  await first.press('Enter');
  await expect(dial.getByRole('searchbox')).toHaveValue('Deploy');
  await expect(first).toBeFocused();
  expect(await first.evaluate((el) => el.style.opacity)).toBe('');
});

test('local index works offline and the dial follows the selected result', async ({
  page,
  context,
}) => {
  await page.goto(path);
  const root = page.locator('#search-dial');
  const count = root.getByRole('status');
  await expect(count).toHaveText('40 of 200 notes');
  const input = root.getByRole('searchbox');
  const face = root.getByRole('button', { name: 'Show next matching note' });
  const requests: string[] = [];
  page.on('request', (req) => {
    if (['xhr', 'fetch', 'ping'].includes(req.resourceType())) requests.push(req.url());
  });
  await context.setOffline(true);
  await input.fill('jUNiper');
  await expect(count).toHaveText('20 of 200 notes');
  await expect(root.locator('[data-note]')).toContainText('Juniper');
  await face.press('ArrowLeft');
  await expect(root.locator('[data-position]')).toHaveText('20 / 20');
  await face.press('ArrowRight');
  await expect(root.locator('[data-position]')).toHaveText('1 / 20');
  await face.click();
  await expect(root.locator('[data-position]')).toHaveText('2 / 20');
  const rect = await face.boundingBox();
  if (!rect) throw new Error('No dial');
  await page.mouse.move(rect.x + rect.width * 0.5, rect.y + rect.height * 0.1);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.9, rect.y + rect.height * 0.5, { steps: 8 });
  await page.mouse.up();
  await expect(root.locator('[data-position]')).toHaveText('7 / 20');
  // The inner edge just outside the tap target also accepts mouse turns.
  await page.mouse.move(rect.x + rect.width * 0.66, rect.y + rect.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.5, rect.y + rect.height * 0.66, { steps: 8 });
  await page.mouse.up();
  await expect(root.locator('[data-position]')).toHaveText('12 / 20');
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await expect(root.locator('[data-position]')).toHaveText('12 / 20');
  await face.press('ArrowLeft');
  await expect(root.locator('[data-position]')).toHaveText('11 / 20');
  await input.fill('nonesuch');
  await expect(count).toHaveText('0 of 200 notes');
  await expect(face).toBeDisabled();
  await root.getByRole('button', { name: 'All', exact: true }).click();
  await expect(count).toHaveText('200 of 200 notes');
  await expect(root.locator('[data-sweep]')).toHaveCSS('stroke-dashoffset', '0px');
  expect(requests).toEqual([]);
  await expect(page).toHaveURL(/reliquary-tc\/#search-dial$/);
});
test('the search recovers if the worker could not load', async ({ page }) => {
  await page.route('**/dial.worker-*.js', (route) => route.abort(), { times: 1 });
  await page.goto(path);
  await page.getByRole('button', { name: 'Retry search' }).click();
  await expect(page.locator('#search-dial [data-count]')).toHaveText('40 of 200 notes');
});
test('small screen touch controls and both themes work with motion reduced', async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    viewport: { width: 320, height: 760 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  await page.goto(path);
  const root = page.locator('#search-dial');
  await root.getByRole('button', { name: 'Guide', exact: true }).tap();
  await expect(root.getByRole('status')).toHaveText('60 of 200 notes');
  await root.getByRole('button', { name: 'Show next matching note' }).tap();
  await expect(root.locator('[data-position]')).toHaveText('2 / 60');
  await expect(root.locator('[data-pointer]')).toHaveCSS('transition-duration', '0s');
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.locator('#theme-toggle').tap();
    await expect(root.locator('.render')).toHaveCSS(
      'background-image',
      new RegExp('search-' + theme + '-480'),
    );
    await expect(root.locator('[data-position]')).toHaveText('2 / 60');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const result = await new AxeBuilder({ page }).include('#search-dial').analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }
  // Start at three o'clock so the initial finger movement competes with vertical scrolling.
  const face = root.locator('.face');
  await face.evaluate((el) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  const rect = await face.boundingBox();
  if (!rect) throw new Error('No dial');
  const scroll = await page.evaluate(() => scrollY);
  const session = await ctx.newCDPSession(page);
  for (let i = 0; i <= 10; i++) {
    const angle = (i * Math.PI) / 20;
    await session.send('Input.dispatchTouchEvent', {
      type: i ? 'touchMove' : 'touchStart',
      touchPoints: [
        {
          x: rect.x + rect.width * (0.5 + 0.4 * Math.cos(angle)),
          y: rect.y + rect.height * (0.5 + 0.4 * Math.sin(angle)),
        },
      ],
    });
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(root.locator('[data-position]')).toHaveText('17 / 60');
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  // Both the axis and the edge of the engraved center allow vertical touch scrolling.
  for (const fraction of [0.5, 0.66]) {
    await face.evaluate((el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    const box = await face.boundingBox();
    if (!box) throw new Error('No dial');
    const center = { x: box.x + box.width * fraction, y: box.y + box.height / 2 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
    for (const dy of [16, 32, 48, 64, 80]) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: center.x, y: center.y - dy }],
      });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scroll);
    // A fling can keep moving the dial under the next touch after the first scroll event.
    await page.evaluate(async () => {
      let previous = scrollY;
      let stable = 0;
      while (stable < 3) {
        await new Promise(requestAnimationFrame);
        stable = scrollY === previous ? stable + 1 : 0;
        previous = scrollY;
      }
    });
    await expect(root.locator('[data-position]')).toHaveText('17 / 60');
  }
  await ctx.close();
});
