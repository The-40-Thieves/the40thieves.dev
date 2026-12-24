import { expect, test } from '@playwright/test';

test('commit ridge defers 3D and preserves the profile when the GPU is unavailable', async ({
  page,
}) => {
  const downloads: string[] = [];
  page.on('request', (req) => {
    if (/survey\.glb|compass-optics/.test(req.url())) downloads.push(req.url());
  });
  await page.setViewportSize({ width: 320, height: 690 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/agent-graph/');
  const launch = page.getByRole('button', { name: '3D ridge', exact: true });
  await expect(launch).toBeVisible();
  expect(downloads).toEqual([]);
  const modal = page.locator('dialog[data-sha]');
  await modal
    .locator('canvas')
    .evaluate((canvas) => Object.defineProperty(canvas, 'getContext', { value: () => null }));
  await launch.click();
  await expect(modal.getByRole('status')).toContainText('3D unavailable');
  await expect(modal.locator('.poster')).toBeVisible();
  await expect(modal.getByRole('slider')).toBeHidden();
  expect(downloads.some((url) => url.endsWith('survey.glb'))).toBe(false);
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
});

test('closing the viewer cancels a slow model download and a failed retry keeps the profile', async ({
  page,
}) => {
  await page.goto('/agent-graph/');
  test.skip(
    !(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))),
    'No WebGL2 on this runner',
  );
  await page.evaluate(() => {
    const fetchAsset = window.fetch.bind(window);
    let slow = true;
    window.fetch = async (input, init) => {
      if (input !== '/brand/survey.glb') return fetchAsset(input, init);
      if (!slow) return new Response(null, { status: 503 });
      slow = false;
      document.body.dataset.model = 'waiting';
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => {
            document.body.dataset.model = 'cancelled';
            reject(new DOMException('Closed', 'AbortError'));
          },
          { once: true },
        );
      });
    };
  });
  const launch = page.getByRole('button', { name: '3D ridge', exact: true });
  await launch.click();
  await expect(page.locator('body')).toHaveAttribute('data-model', 'waiting');
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-model', 'cancelled');
  await launch.click();
  await expect(page.locator('dialog[data-sha] [role=status]')).toContainText('3D unavailable');
  await expect(page.locator('dialog[data-sha] .poster')).toBeVisible();
});

test('inspect the live commit terrain, reset and reopen', async ({ page }) => {
  await page.goto('/reliquary-tc/');
  const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  test.skip(!webgl, 'No WebGL2 on this runner');
  const launch = page.getByRole('button', { name: '3D ridge', exact: true });
  const modal = page.locator('dialog[data-sha]');
  const surface = modal.locator('canvas');
  await launch.click();
  await expect(surface).toBeFocused({ timeout: 15000 });
  await surface.press('ArrowLeft');
  const slider = modal.getByRole('slider');
  await slider.fill('90');
  await expect(slider).toHaveValue('90');
  await modal.getByRole('button', { name: 'Reset' }).click();
  await expect(slider).toHaveValue('0');
  await page.keyboard.press('Escape');
  await launch.click();
  await expect(surface).toBeVisible();
  expect(
    await surface.evaluate(
      (el) => !el.dispatchEvent(new Event('webglcontextlost', { cancelable: true })),
    ),
  ).toBe(true);
  await expect(modal.getByRole('status')).toContainText('3D unavailable');
  await modal.getByRole('button', { name: 'Close 3D ridge' }).click();
  await expect(launch).toBeFocused();
});

test('a closed map cancels pending rendering and the compass can retry after a network error', async ({
  page,
}) => {
  await page.goto('/');
  test.skip(
    !(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))),
    'No WebGL2 on this runner',
  );
  await page.evaluate(() => {
    const request = window.fetch.bind(window);
    let n = 0;
    window.fetch = async (input, init) => {
      if (input !== '/brand/survey.glb' || ++n > 2) return request(input, init);
      if (n === 2) return new Response(null, { status: 503 });
      document.body.dataset.model = 'loading';
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => {
            document.body.dataset.model = 'cancelled';
            reject(new DOMException('Closed', 'AbortError'));
          },
          { once: true },
        );
      });
    };
  });
  const toggle = page.locator('.map-toggle');
  const live = page.locator('.live');
  await toggle.click();
  await live.click();
  await expect(page.locator('body')).toHaveAttribute('data-model', 'loading');
  await toggle.click();
  await expect(page.locator('body')).toHaveAttribute('data-model', 'cancelled');
  await toggle.click();
  await live.click();
  await expect(live).toHaveText('2D');
  await live.click();
  await expect(live).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 });
});
