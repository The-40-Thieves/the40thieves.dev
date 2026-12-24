import { expect, test } from '@playwright/test';
import type { Manifest } from '@the40thieves/schemas';

const routes = ['homebrew-tap', 'scoop-bucket'];
test.describe('package commands', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' });
  for (const slug of routes) {
    test(slug + ' copies each published command independently', async ({ page, request }) => {
      const { projects } = (await (await request.get('/manifest.json')).json()) as Manifest;
      const shell = projects.find((p) => p.slug === slug)?.install.shell;
      if (!shell) throw new Error('Missing package commands for ' + slug);
      const lines = shell
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      await page.goto('/' + slug + '/#install');
      const steps = page.locator('.packages details');
      await expect(steps).toHaveCount(lines.length);
      await expect(page.locator('.packages .panel-label')).toHaveText(
        slug === 'scoop-bucket' ? ['PowerShell'] : [],
      );
      for (const [i, line] of lines.entries()) {
        const step = steps.nth(i);
        const summary = step.locator('summary');
        await summary.press('Enter');
        await expect(step.locator('code')).toBeHidden();
        await summary.press('Space');
        await expect(step.locator('code')).toHaveText(line);
        const button = step.getByRole('button', { name: 'Copy' });
        await expect(button).toHaveAccessibleName(
          'Copy ' + (await summary.locator('strong').innerText()),
        );
        await button.click();
        await expect(step.locator('button')).toHaveText('Copied');
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(line);
        if (line.includes(' install ')) {
          await expect(step.getByRole('link')).toHaveAttribute(
            'href',
            '/' + String(line.split('/').at(-1)) + '/',
          );
        }
      }
    });
  }
});

test.describe('static package pages', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 760 } });
  test('package links lead from each installation section back to the project without scripts', async ({
    page,
  }) => {
    for (const [slug, source] of [
      ['agent-graph', 'scoop-bucket'],
      ['reliquary-tc', 'homebrew-tap'],
      ['alexandria-mcp', 'homebrew-tap'],
    ]) {
      await page.goto('/' + slug + '/#install');
      const link = page.locator(
        'section[aria-labelledby="install"] a[href="/' + source + '/#install"]',
      );
      await link.click();
      await expect(page.locator('#install')).toBeInViewport();
      await page.locator('.packages a[href="/' + slug + '/"]').click();
      expect(new URL(page.url()).pathname).toBe('/' + slug + '/');
    }
  });
  test('small screens show complete commands without inert copy controls', async ({ page }) => {
    for (const slug of routes) {
      await page.goto('/' + slug + '/#install');
      const group = page.locator('.packages');
      await expect(group.locator('pre').first()).toBeVisible();
      await expect(group.getByRole('button', { name: 'Copy' })).toHaveCount(0);
      expect(
        await group
          .locator('pre')
          .evaluateAll((blocks) => blocks.every((n) => n.scrollWidth <= n.clientWidth)),
      ).toBeTruthy();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
  });
});
