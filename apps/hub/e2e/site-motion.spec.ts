import { expect, test } from '@playwright/test';

test('only the selected project title participates and its name is released after navigation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects/');
  const links = page.locator('.repositories .project-link');
  await expect(links.first()).toBeVisible();
  for (const link of await links.all()) {
    await link.evaluate((el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    const result = await link.evaluate(async (el) => {
      const url = (el as HTMLAnchorElement).href;
      const event = new Event('pageswap');
      Object.assign(event, {
        activation: { entry: { url } },
        viewTransition: { finished: Promise.resolve() },
      });
      window.dispatchEvent(event);
      const selected = document.querySelectorAll('[data-journey]');
      const name = getComputedStyle(el.querySelector('.name') ?? el).viewTransitionName;
      await Promise.resolve();
      return [selected.length, name, document.querySelectorAll('[data-journey]').length];
    });
    expect(result, (await link.getAttribute('href')) ?? 'project').toEqual([
      1,
      'project-heading',
      0,
    ]);
  }
});

test('mobile menu, field note and tools reveal once and stay still under reduced motion', async ({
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
