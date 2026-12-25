import { expect, test } from '@playwright/test';

for (const action of ['stop', 'confirm']) {
  test(
    'opening another ' + action + ' link in the same tab replaces the proof',
    async ({ page }) => {
      await page.addInitScript(() => {
        Reflect.deleteProperty(Crypto.prototype, 'randomUUID');
      });
      const first = crypto.randomUUID();
      const second = crypto.randomUUID();
      const path = '/subscription?action=' + action;
      await page.route('**/subscription?*', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<form data-action="${action}" method="post" action="/subscription"><input type="hidden" name="${action}"><button disabled>Continue</button></form><script defer src="/release-email.js"></script>`,
        }),
      );
      await page.route('**/subscription', (route) => route.fulfill({ body: 'Done' }));
      await page.goto(path + '#' + first);
      const button = page.getByRole('button');
      const input = page.locator('input');
      await expect(input).toHaveValue(first);
      await page.evaluate(() => {
        location.hash = 'invalid';
      });
      await expect(button).toBeDisabled();
      await expect(input).toHaveValue('');
      await page.evaluate((value) => {
        location.hash = value;
      }, second);
      await expect(input).toHaveValue(second);
      await expect(button).toBeEnabled();
      expect(new URL(page.url()).hash).toBe('');
      const marker = await page.evaluate(() => JSON.stringify(history.state));
      expect(marker).not.toContain(second);
      await page.goBack();
      await expect(button).toBeDisabled();
      await expect(input).toHaveValue('');
      await page.goForward();
      await expect(button).toBeDisabled();
      await expect(input).toHaveValue('');
      await page.evaluate((value) => {
        location.hash = value;
      }, second);
      await expect(button).toBeEnabled();
      const sent = page.waitForRequest((req) => req.method() === 'POST');
      await button.click();
      const request = await sent;
      expect(request.postData()).toBe(action + '=' + second);
      expect(request.url()).not.toContain(second);
    },
  );
}
