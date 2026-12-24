import { expect, test } from '@playwright/test';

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
