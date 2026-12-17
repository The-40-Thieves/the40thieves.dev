import { test, expect } from '@playwright/test';
for (const current of [true, false]) {
  test(
    'GitHub counts use ' + (current ? 'a recent snapshot' : 'the static fallback when expired'),
    async ({ page }) => {
      const sha = 'b'.repeat(40);
      const repo = 'https://github.com/The-40-Thieves/codecalc';
      await page.route('**/activity.json', async (route) => {
        await route.fulfill({
          json: {
            at: new Date(Date.now() - (current ? 0 : 3600000)).toISOString(),
            rows: [{ repo, sha, checks: 'SUCCESS', pulls: 9876, issues: 6789, milestones: 45 }],
          },
        });
      });
      const refreshed = page.waitForResponse('**/activity.json');
      await page.goto('/codecalc/');
      await page.locator('section[data-repo]').scrollIntoViewIfNeeded();
      await refreshed;
      const pulls = page.locator('a[href="' + repo + '/pulls"]');
      if (current) {
        await expect(pulls).toHaveText('Pull requests (9876)');
        await expect(page.locator('[data-checks]')).toHaveAttribute(
          'href',
          repo + '/commit/' + sha,
        );
        await expect(page.locator('[data-activity-date]')).toContainText('updated');
      } else {
        await expect(pulls).not.toContainText('9876');
        await expect(page.locator('[data-activity-date]')).toBeEmpty();
      }
    },
  );
}
