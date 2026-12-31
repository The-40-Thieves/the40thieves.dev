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

test('desktop instrument starts on interaction and leaves the Atlas below the hero', async ({
  page,
}) => {
  const downloads: string[] = [];
  page.on('request', (req) => {
    if (/obsidian\.bin|GLTFLoader|obsidian\.[\w-]+\.js/.test(req.url())) downloads.push(req.url());
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.effects')).toBeVisible();
  const hero = await page.locator('.showcase').boundingBox();
  const map = await page.locator('.scene').boundingBox();
  if (!map || !hero) throw Error('Missing homepage scene');
  expect(map.y).toBeGreaterThanOrEqual(hero.y + hero.height - 1);
  expect(downloads).toEqual([]);
  test.skip(
    !(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))),
    'No WebGL2',
  );
  await page.mouse.move(870, 282);
  await expect(page.locator('.optic')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.live')).toHaveAttribute('aria-pressed', 'true');
  expect(downloads.filter((url) => url.endsWith('obsidian.bin'))).toHaveLength(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.optic')).toBeHidden();
  await expect(page.locator('.bezel')).toHaveCSS('animation-name', 'none');
});

test('the instrument unwinds into the Atlas and rewinds with native scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const stage = page.locator('.dawn');
  const contours = stage.locator('.contours');
  const dial = stage.locator('.dial');
  const scroll = async (top: number) => {
    await page.evaluate((top) => {
      window.scrollTo({ top, behavior: 'instant' });
    }, top);
  };
  await expect(stage).toHaveAttribute('data-survey', '');
  await expect(contours).toBeHidden();
  await expect(stage.locator('.trail svg')).toHaveCSS('clip-path', /inset\(/);
  await scroll(125);
  await expect(contours).toBeVisible();
  await expect(dial).toHaveCSS('--separation', '1');
  await expect.poll(() => dial.evaluate((el) => Number(el.style.opacity))).toBeLessThan(0.95);
  const pose = await dial.evaluate((el) => el.style.transform);
  // The leading pins light while the contour lines are still settling.
  await scroll(220);
  await expect(stage.locator('.pin').first()).toHaveCSS('--arrival', '1');
  await expect(stage.locator('.pin').last()).toHaveCSS('--arrival', '0.32');
  await expect(contours).toBeVisible();
  await scroll(620);
  await expect(dial).toHaveCSS('opacity', '0');
  await expect(stage).toHaveCSS('--traced', '1');
  await expect(stage.locator('.pin').last()).toHaveCSS('--arrival', '1');
  await scroll(125);
  await expect.poll(() => dial.evaluate((el) => el.style.transform)).toBe(pose);
  await stage.locator('.pause').click();
  await expect(contours).toBeHidden();
  await expect(dial).toHaveCSS('opacity', '1');
  await expect(stage.locator('.trail svg')).toHaveCSS('clip-path', 'none');
  await stage.locator('.pause').click();
  await expect(contours).toBeVisible();
  await scroll(0);
  await expect(contours).toBeHidden();
  await expect(dial).toHaveCSS('--separation', '0');
});

test('coarse scroll steps keep intermediate instrument frames and respect interrupted motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const stage = page.locator('.dawn');
  const dial = stage.locator('.dial');
  await expect(stage).toHaveAttribute('data-survey', '');
  const frames = await dial.evaluate(async (el) => {
    const values = new Set<number>();
    window.scrollTo({ top: 240, behavior: 'instant' });
    for (let i = 0; i < 60; i++) {
      await new Promise(requestAnimationFrame);
      const separation = Number(el.style.getPropertyValue('--separation'));
      if (separation > 0 && separation < 1) values.add(separation);
      if (el.style.opacity === '0') break;
    }
    return values.size;
  });
  expect(frames).toBeGreaterThan(2);
  await expect(dial).toHaveCSS('opacity', '0');
  // Locator clicks can scroll the sticky header out of the scroll-padding
  // region, rewinding the dial before pointerdown. Hit the visible switch.
  const toggle = page.locator('#theme-toggle');
  await expect(toggle).toBeInViewport({ ratio: 1 });
  const button = await toggle.boundingBox();
  if (!button) throw new Error('Theme switch has no visible bounds');
  await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => window.scrollY)).toBe(240);
  await expect(dial).toHaveCSS('opacity', '0');
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(stage).not.toHaveAttribute('data-survey', '');
  await expect(dial).toHaveCSS('transform', 'none');
  await expect(stage.locator('.contours')).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(dial).toHaveCSS('--separation', '0');
  await expect(dial).toHaveCSS('opacity', '1');
});

test('Atlas selection follows the theme switch from desktop to mobile and back', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  await page.locator('.pin[href="#note-agent-graph"]').focus();
  await page.locator('#theme-toggle').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('.map-toggle').click();
  const picker = page.locator('.atlas-choice');
  await expect(picker).toHaveValue('agent-graph');
  await picker.selectOption('codecalc');
  await page.setViewportSize({ width: 1200, height: 760 });
  await expect(page.locator('.pin[aria-current]')).toHaveAttribute('href', '#note-codecalc');
  await expect(page.locator('.open-project')).toHaveAttribute('href', /\/codecalc\/$/);
  // Browser scroll anchoring during a resize can leave the dial mid-transition.
  // Inspect the finished pose at a known position on the ridge.
  await page.locator('.scene').evaluate((scene) => {
    scene.scrollIntoView({ behavior: 'instant' });
  });
  await expect(page.locator('.dial')).toHaveCSS('opacity', '0');
  await page.locator('.pin[href="#note-agent-graph"]').hover();
  await expect(picker).toHaveValue('agent-graph');
  expect(errors).toEqual([]);
});

test('compact Atlas keeps the project picker and respects reduced motion without loading the model', async ({
  page,
}) => {
  const downloads: string[] = [];
  page.on('request', (req) => {
    if (req.url().endsWith('obsidian.bin')) downloads.push(req.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  await page.evaluate(() => {
    window.scrollTo({ top: 490, behavior: 'instant' });
  });
  await expect(page.locator('.contours')).toBeVisible();
  await page.locator('.map-toggle').click();
  await page.locator('.atlas-choice').selectOption({ index: 1 });
  const slug = await page.locator('.atlas-choice').inputValue();
  const revision = await page.locator('.pin').first().getAttribute('data-revision');
  await expect(page.locator('.task code')).toBeVisible();
  await expect(page.locator('.task code')).toHaveText(revision ?? 'missing');
  await expect(page.locator('.open-project')).toHaveAttribute(
    'href',
    new URL('/' + slug + '/', page.url()).href,
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.contours')).toBeHidden();
  await expect(page.locator('.dial')).toHaveCSS('transform', 'none');
  await expect(page.locator('.atlas-choice')).toBeVisible();
  expect(downloads).toEqual([]);
});

test('the instrument cancels pending rendering and can retry after a network error', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  test.skip(
    !(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))),
    'No WebGL2 on this runner',
  );
  await page.evaluate(() => {
    const request = window.fetch.bind(window);
    let n = 0;
    window.fetch = async (input, init) => {
      if (input !== '/brand/obsidian.bin' || ++n > 2) return request(input, init);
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
  const live = page.locator('.live');
  await live.hover();
  await expect(live).toHaveText('3D');
  await live.click();
  await expect(page.locator('body')).toHaveAttribute('data-model', 'loading');
  await live.click();
  await expect(page.locator('body')).toHaveAttribute('data-model', 'cancelled');
  await live.click();
  await expect(live).toHaveText('2D');
  await live.click();
  await expect(live).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 });
  await expect(live).toHaveAttribute('title', '3D instrument and live reflections');
  await expect(page.locator('.dawn')).toHaveCSS('--instrument-void', '#050608');
  await page.locator('#theme-toggle').click();
  await expect(page.locator('.dawn')).toHaveCSS('--instrument-void', '#f1efe9');
});

for (const swipe of ['short', 'past the dial']) {
  test('mobile handles a delayed Atlas chunk on a swipe ' + swipe, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const release = Promise.withResolvers<undefined>();
    await page.route('**/atlas-motion.*.js', async (route) => {
      await release.promise;
      await route.continue();
    });
    await page.goto('/');
    const dial = page.locator('.dawn .dial');
    await dial.evaluate((el, short) => {
      const poses = new Set<number>();
      let loading = true;
      new MutationObserver(() => {
        const value = Number(el.style.getPropertyValue('--separation'));
        if (value > 0 && value < 1) poses.add(value);
        el.dataset.poses = String(poses.size);
        if (loading && el.style.getPropertyValue('--separation')) {
          loading = false;
          window.dispatchEvent(new PageTransitionEvent('pageshow'));
        }
      }).observe(el, { attributes: true, attributeFilter: ['style'] });
      window.scrollTo({ top: short ? 90 : 340, behavior: 'instant' });
    }, swipe === 'short');
    release.resolve(undefined);
    if (swipe === 'short') {
      await expect.poll(() => dial.evaluate((el) => Number(el.dataset.poses))).toBeGreaterThan(2);
    } else {
      await expect(dial).toHaveCSS('--separation', '1');
      await expect(dial).toHaveAttribute('data-poses', '0');
    }
  });
}

test.describe('Commit Atlas touch input', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('a swipe can reverse after the dial loads mid-gesture', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const release = Promise.withResolvers<undefined>();
    let waiting = false;
    await page.route('**/atlas-motion.*.js', async (route) => {
      waiting = true;
      await release.promise;
      await route.continue();
    });
    const session = await page.context().newCDPSession(page);
    const stage = page.locator('.dawn');
    const dial = stage.locator('.dial');
    const position = () => page.evaluate(() => window.scrollY);
    const move = (y: number) =>
      session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 125, y }] });
    const endTouch = () =>
      session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    let touching = false;

    try {
      await page.goto('/');
      await expect(stage).toHaveAttribute('data-moving', '');
      // Keep the same contact throughout so native momentum cannot mask a scroll jump.
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 125, y: 690 }],
      });
      touching = true;
      // Leave room for the browser to consume the first move as touch slop.
      for (const y of [650, 550, 450, 350, 270, 190]) await move(y);
      await expect.poll(position).toBeGreaterThan(350);
      await expect.poll(() => waiting).toBe(true);
      const scrolled = await position();
      await expect(stage).not.toHaveAttribute('data-survey', '');
      release.resolve(undefined);
      await expect(dial).toHaveCSS('--separation', '1');
      expect(await position()).toBe(scrolled);

      for (const y of [280, 360, 460, 560, 660, 760]) await move(y);
      await expect.poll(position).toBe(0);
      await expect(dial).toHaveCSS('--separation', '0');
      await endTouch();
      touching = false;
      await expect(dial).toBeInViewport();
    } finally {
      release.resolve(undefined);
      // Only a failed gesture needs cleanup. Don't mask the original failure.
      if (touching) await endTouch().catch(() => undefined);
    }
  });
});

test('initial pageshow keeps a swipe that started after the dial mounted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  const pose = await page.locator('.dawn .dial').evaluate((el) => {
    window.scrollTo({ top: 90, behavior: 'instant' });
    // Queue a normal scroll frame, then simulate a slow image finishing before it.
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new PageTransitionEvent('pageshow'));
    return el.style.getPropertyValue('--separation');
  });
  expect(Number(pose)).toBe(0);
  await expect
    .poll(() =>
      page
        .locator('.dawn .dial')
        .evaluate((el) => Number(el.style.getPropertyValue('--separation'))),
    )
    .toBeGreaterThan(0);
});

test('native Back and Forward restore the Atlas before the next paint', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const dial = page.locator('.dawn .dial');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  await page.evaluate(() => {
    // Isolate an instant browser restoration from the site's smooth anchor scroll.
    document.documentElement.style.scrollBehavior = 'auto';
    history.pushState(null, '', '#projects');
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
  });
  await expect(dial).toHaveCSS('opacity', '0');
  for (const direction of ['back', 'forward'] as const) {
    const restored = await dial.evaluate(
      (el, step) =>
        new Promise<number[]>((resolve) => {
          window.addEventListener(
            'popstate',
            () => {
              requestAnimationFrame(() => {
                resolve([window.scrollY, Number(el.style.getPropertyValue('--separation'))]);
              });
            },
            { once: true },
          );
          history[step]();
        }),
      direction,
    );
    if (direction === 'back') expect(restored).toEqual([0, 0]);
    else {
      expect(restored[0]).toBeGreaterThan(340);
      expect(restored[1]).toBe(1);
    }
  }
});

test('Back to the hashless entry before pageshow seeks the restored position', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const dial = page.locator('.dawn .dial');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  await page.evaluate(() => {
    history.pushState(null, '', '#projects');
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
  });
  await expect(dial).toHaveCSS('opacity', '0');
  const pose = await dial.evaluate(
    (el) =>
      new Promise<string>((resolve) => {
        window.addEventListener(
          'popstate',
          () => {
            // Reproduce browser restoration and initial pageshow before the next frame.
            window.scrollTo({ top: 0, behavior: 'instant' });
            window.dispatchEvent(new Event('scroll'));
            window.dispatchEvent(new PageTransitionEvent('pageshow'));
            resolve(el.style.getPropertyValue('--separation'));
          },
          { once: true },
        );
        history.back();
      }),
  );
  expect(pose).toBe('0');
});

test('an exception during Atlas startup leaves the static route usable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    SVGPathElement.prototype.getTotalLength = function () {
      if (this.classList.contains('atlas-route')) {
        document.body.dataset.mountFailure = 'caught';
        throw new Error('Unavailable SVG geometry');
      }
      return SVGGeometryElement.prototype.getTotalLength.call(this);
    };
  });
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-mount-failure', 'caught');
  await expect(page.locator('.dawn')).not.toHaveAttribute('data-survey');
  await page.locator('.map-toggle').click();
  await page.locator('.atlas-choice').selectOption('codecalc');
  await expect(page.locator('.open-project')).toHaveAttribute('href', /\/codecalc\/$/);
  expect(errors).toEqual([]);
});

test('missing optional artwork and motion preserve the site title and Atlas controls', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/brand/obsidian-night*.webp', (route) => route.abort());
  await page.route('**/atlas-motion.*.js', (route) => route.abort());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('#site-name .bezel span')).toBeVisible();
  await page.locator('.map-toggle').click();
  await page.locator('.atlas-choice').selectOption('codecalc');
  await expect(page.locator('.open-project')).toHaveAttribute('href', /\/codecalc\/$/);
  const pin = page.locator('.pin[href="#note-agent-graph"]');
  await pin.dispatchEvent('pointermove', { pointerType: 'pen' });
  await expect(pin).toHaveAttribute('aria-current', 'true');
  await expect(pin.locator('b')).toBeVisible();
  await expect(page.locator('.dawn')).not.toHaveAttribute('data-survey');
  await page.locator('#theme-toggle').click();
  await expect(page.locator('#site-name .bezel span')).toBeHidden();
  expect(errors).toEqual([]);
});
