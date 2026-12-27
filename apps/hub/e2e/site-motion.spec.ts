import { expect, test } from '@playwright/test';

test('the color fan and vault dial keep their curves and respect motion changes', async ({
  page,
}) => {
  for (const [path, selector, easing] of [
    ['/', '.swatches g', 'cubic-bezier(0.2, 0.85, 0.2, 1)'],
    ['/reliquary-tc/', '.dial .ticks', 'cubic-bezier(0.22, 1.55, 0.42, 1)'],
  ] as const) {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(path);
    const artwork = page.locator(selector).first();
    await expect(artwork).toHaveCSS('transition-timing-function', easing);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(artwork).toHaveCSS('transition-property', 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(artwork).toHaveCSS('transition-timing-function', easing);
  }
});

test('the vault discards interrupted highlights until the next interaction', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/reliquary-tc/');
  const reflection = page.locator('.dial .polish');
  const sheen = reflection.locator('.shine');
  // Hold the first sweep in flight even on a slow runner.
  const started = await sheen.evaluate((el) => {
    document.querySelector<HTMLButtonElement>('#theme-toggle')?.click();
    const animation = el.getAnimations().at(0);
    animation?.pause();
    return Boolean(animation);
  });
  expect(started).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(reflection).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(reflection).toBeHidden();
  expect(await sheen.evaluate((el) => el.getAnimations().length)).toBe(0);

  const restarted = await sheen.evaluate((el) => {
    const toggle = document.querySelector<HTMLButtonElement>('#theme-toggle');
    toggle?.click();
    toggle?.click();
    return el.getAnimations().map((animation) => animation.playState);
  });
  expect(restarted).toEqual(['running']);
  await expect(reflection).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('the homepage reflection keeps its 760 ms duration after CSS minification', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  const duration = await page.locator('.dawn .sunlight').evaluate(async (light) => {
    const changed = new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        observer.disconnect();
        resolve();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
    });
    const toggle = document.querySelector<HTMLButtonElement>('#theme-toggle');
    if (!toggle) throw new Error('Missing theme control');
    toggle.click();
    await changed;
    return light.getAnimations().map((animation) => animation.effect?.getTiming().duration);
  });
  expect(duration).toContain(760);
});

test('restoring the current theme or reversing synchronously leaves the reflection still', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  const counts = await page.locator('.dawn .sunlight').evaluate(async (light) => {
    const root = document.documentElement;
    const original = root.dataset.theme ?? 'dark';
    root.dataset.theme = original;
    await Promise.resolve();
    const restored = light.getAnimations().length;
    root.dataset.theme = original === 'light' ? 'dark' : 'light';
    root.dataset.theme = original;
    await Promise.resolve();
    return [restored, light.getAnimations().length];
  });
  expect(counts).toEqual([0, 0]);
});

test('the homepage theme switch keeps both swatch layers on the scene curve', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // A same-document theme switch should work independently of page navigation.
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'navigation');
  });
  await page.goto('/');
  await page.locator('.mini-fan').scrollIntoViewIfNeeded();
  const scene = await page.locator('#theme-toggle').evaluate(async (button) => {
    (button as HTMLButtonElement).click();
    const transition = document.activeViewTransition;
    if (!transition) return null;
    await transition.ready;
    const layers = new Set(
      document
        .getAnimations()
        .map((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement),
    );
    return ['group', 'old', 'new'].map((part) => {
      const selector = '::view-transition-' + part + '(swatch-fan)';
      const style = getComputedStyle(document.documentElement, selector);
      return {
        part,
        active: layers.has(selector),
        duration: style.animationDuration,
        curve: style.animationTimingFunction,
      };
    });
  });
  const timing = {
    active: true,
    duration: '0.52s',
    curve: 'cubic-bezier(0.2, 0.78, 0.25, 1)',
  };
  expect(scene).toEqual(['group', 'old', 'new'].map((part) => ({ part, ...timing })));
});

test('the library fan keeps its scene timing and returns instantly with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    window.addEventListener('pagereveal', (event) => {
      const root = document.documentElement;
      const transition = event.viewTransition;
      if (!transition) {
        root.dataset.testScene = 'instant';
        return;
      }
      // The browser discards these pseudo-elements once the transition finishes.
      void transition.ready.then(
        () => {
          const group = getComputedStyle(root, '::view-transition-group(swatch-fan)');
          const header = (part: string) =>
            getComputedStyle(root, '::view-transition-' + part + '(site-navigation)');
          root.dataset.testHeader = [
            header('old').display,
            header('new').animationName,
            header('group').animationName,
          ].join(' ');
          const layers = new Set(
            document
              .getAnimations()
              .filter((animation) => animation.playState === 'running')
              .map((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement),
          );
          root.dataset.testFan = ['group', 'old', 'new']
            .filter((type) => layers.has('::view-transition-' + type + '(swatch-fan)'))
            .join(' ');
          root.dataset.testScene = group.animationDuration + ' ' + group.animationTimingFunction;
        },
        () => {
          root.dataset.testScene = 'skipped';
        },
      );
    });
  });
  await page.goto('/');
  await page.locator('.library-card a[href="/design/library/"]').click();
  await expect(page).toHaveURL('/design/library/');
  const artwork = page.locator('head link[rel="expect"][href="#library-fan"]');
  await expect(artwork).toHaveAttribute('blocking', 'render');
  await expect(page.locator('svg#library-fan')).toHaveCount(1);
  const waitsForFan = () =>
    artwork.evaluate((link) => matchMedia(link.getAttribute('media') ?? '').matches);
  expect(await waitsForFan()).toBe(true);
  await expect(page.locator('html')).toHaveAttribute('data-test-fan', 'group old new');
  await expect(page.locator('html')).toHaveAttribute('data-test-header', 'none none none');
  await expect(page.locator('html')).toHaveAttribute(
    'data-test-scene',
    '0.52s cubic-bezier(0.2, 0.78, 0.25, 1)',
  );
  await expect(page.locator('svg#library-fan')).toHaveCSS('view-transition-name', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await waitsForFan()).toBe(false);
  await page.locator('.brand').click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('html')).toHaveAttribute('data-test-scene', 'instant');
});

test('the library fan stays in the page without navigation details', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'navigation');
  });
  const artwork = page.locator('head link[rel="expect"][href="#library-fan"]');
  await page.goto('/');
  await expect(page.locator('.mini-fan')).toHaveCSS('view-transition-name', 'swatch-fan');
  await page.locator('.library-card a[href="/design/library/"]').click();
  await expect(page).toHaveURL('/design/library/');
  expect(await page.evaluate(() => 'navigation' in window)).toBe(false);
  await expect(page.locator('#library-fan')).toHaveCSS('view-transition-name', 'none');
  await expect(artwork).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL('/');
  await page.goForward();
  await expect(page).toHaveURL('/design/library/');
  await expect(page.locator('#library-fan')).toHaveCSS('view-transition-name', 'none');
  await expect(artwork).toHaveCount(0);
});

test('the library fan also waits on an uncached Forward at the scene breakpoint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 801, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.locator('.library-card a[href="/design/library/"]').click();
  await expect(page).toHaveURL('/design/library/');
  await page.goBack();
  await expect(page).toHaveURL('/');
  // Playwright disables Chromium's back/forward cache. Require a fresh
  // document response so a restored DOM cannot satisfy the link assertion.
  const response = await page.goForward();
  expect(response?.ok()).toBe(true);
  await expect(page).toHaveURL('/design/library/');
  await expect(page.locator('head link[rel="expect"][href="#library-fan"]')).toHaveAttribute(
    'blocking',
    'render',
  );
});

test('the library fan never delays direct visits, reloads or hidden artwork', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const artwork = page.locator('head link[rel="expect"][href="#library-fan"]');
  await page.goto('/');
  await page.goto('/design/library/');
  await expect(artwork).toHaveCount(0);
  await page.reload();
  await expect(artwork).toHaveCount(0);
  await page.goto('/');
  await expect(page.locator('.mini-fan')).not.toBeInViewport();
  // Simulate returning after a stopped library response left a handoff behind.
  await page.evaluate(() => {
    const entry = window.navigation.currentEntry;
    if (!entry) throw new Error('Expected a homepage history entry');
    sessionStorage.setItem('the40thieves.library-transition', entry.key);
  });
  await page
    .locator('.masthead a[href="/design/library/"]')
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL('/design/library/');
  await expect(artwork).toHaveCount(0);
  for (const mode of ['forced-colors', 'reduced', 'mobile']) {
    await page.emulateMedia({
      forcedColors: mode === 'forced-colors' ? 'active' : 'none',
      reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
    });
    if (mode === 'mobile') await page.setViewportSize({ width: 800, height: 844 });
    await page.goto('/');
    await page.locator('.library-card a[href="/design/library/"]').click();
    await expect(page).toHaveURL('/design/library/');
    await expect(artwork).toHaveCount(0);
  }
});

test('the library opens normally when tab storage is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('Unavailable', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await page.locator('.library-card a[href="/design/library/"]').click();
  await expect(page).toHaveURL('/design/library/');
  await expect(page.locator('head link[href="#library-fan"]')).toHaveCount(0);
  await expect(page.locator('#library-fan')).toHaveCSS('view-transition-name', 'none');
});

test('directory navigation pairs two heading snapshots and releases them on arrival', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    window.addEventListener('pagereveal', (event) => {
      const transition = event.viewTransition;
      if (!transition) return;
      void transition.ready.then(
        () => {
          const labels = document
            .getAnimations()
            .map((item) => (item.effect as KeyframeEffect | null)?.pseudoElement);
          const layers = ['old', 'new'].filter((type) =>
            labels.includes('::view-transition-' + type + '(project-heading)'),
          );
          document.documentElement.dataset.testPair = String(layers.length);
        },
        () => {},
      );
    });
  });
  await page.goto('/projects/');
  const link = page.locator('#project-codecalc .project-link');
  await link.evaluate((el) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page).toHaveURL(/\/codecalc\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-test-pair', '2');
  await expect(page.locator('[data-journey]')).toHaveCount(0);
  await page.locator('.brand').click();
  await expect(page.locator('html')).toHaveAttribute('data-test-pair', '0');
  await expect(page.locator('[data-journey]')).toHaveCount(0);
});

test('mobile menu, field note and tools use the reveal animation and stay still under reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 });
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    const animation = reducedMotion === 'reduce' ? 'none' : 'unfold';
    await page.goto('/');
    await page.locator('.menu-toggle').click();
    await expect(page.locator('#main-nav')).toHaveCSS('animation-name', animation);
    await page.keyboard.press('Escape');
    await page.locator('#note-agent-graph summary').click();
    await expect(page.locator('#note-agent-graph .note')).toHaveCSS('animation-name', animation);
    await page.goto('/tools/');
    await page.locator('.ta-info').first().click();
    await expect(page.locator('.ta-extra').first()).toHaveCSS('animation-name', animation);
  }
});
