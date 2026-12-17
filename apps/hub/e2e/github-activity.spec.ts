import { test, expect } from '@playwright/test';
for (const mode of ['recent', 'expired', 'without checks']) {
  const current = mode !== 'expired';
  test('GitHub activity ' + mode, async ({ page }) => {
    const sha = 'b'.repeat(40);
    const repo = 'https://github.com/The-40-Thieves/codecalc';
    await page.route('**/activity.json', async (route) => {
      await route.fulfill({
        json: {
          at: new Date(Date.now() - (current ? 0 : 3600000)).toISOString(),
          rows: [
            {
              repo,
              sha,
              checks: mode === 'without checks' ? null : 'SUCCESS',
              pulls: 9876,
              issues: 6789,
              milestones: 45,
            },
          ],
        },
      });
    });
    const refreshed = page.waitForResponse('**/activity.json');
    await page.goto('/codecalc/');
    await page.locator('section[data-repo]').scrollIntoViewIfNeeded();
    await refreshed;
    const pulls = page.locator('a[href="' + repo + '/pulls"]');
    if (current) {
      if (mode === 'without checks')
        await expect(page.locator('[data-checks]')).toContainText('Latest commit');
      await expect(pulls).toHaveText('Pull requests (9876)');
      await expect(page.locator('[data-checks]')).toHaveAttribute('href', repo + '/commit/' + sha);
      await expect(page.locator('[data-activity-date]')).toContainText('updated');
    } else {
      await expect(pulls).not.toContainText('9876');
      await expect(page.locator('[data-activity-date]')).toBeEmpty();
    }
    // A hidden check link takes its separator with it.
    const line = page.locator('p', { has: page.locator('[data-checks]') });
    expect(await line.innerText()).not.toMatch(/·\s*·/);
  });
}
