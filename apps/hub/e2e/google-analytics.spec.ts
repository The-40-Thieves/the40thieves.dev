import { expect, test, type Page } from '@playwright/test';

const origin = 'https://the40thieves.dev';
const tag = 'https://www.googletagmanager.com/gtm.js?id=GTM-KMX8H9GK';
const preference = 'hub.google-analytics.v1';
test.use({ serviceWorkers: 'block' });

// Simulate the production origin locally. No analytics leave the browser.
async function intercept(page: Page, baseURL: string | undefined) {
  if (!baseURL || new URL(baseURL).hostname !== '127.0.0.1')
    throw new Error('Local Worker required');
  const requests: string[] = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.origin === baseURL) {
      const response = await route.fetch({
        url: baseURL + url.pathname + url.search,
        maxRedirects: 0,
      });
      return route.fulfill({ response });
    }
    if (url.hostname.includes('google')) requests.push(url.href);
    if (url.href === tag) {
      return route.fulfill({
        contentType: 'application/javascript',
        body: `document.cookie = "_ga=mock; Path=/; Secure";
               document.cookie = "_ga_CT1Q29QSHG=mock; Path=/; Domain=the40thieves.dev; Secure";`,
      });
    }
    return route.abort();
  });
  return requests;
}

test('consent precedes the tag, survives navigation and can be withdrawn', async ({
  page,
  baseURL,
}) => {
  const requests = await intercept(page, baseURL);
  await page.goto(origin + '/?utm_campaign=private#projects');
  await page.getByRole('button', { name: 'Analytics preferences' }).click();
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Allow Google Analytics' }).click();
  await expect.poll(() => page.evaluate(() => document.cookie)).toContain('_ga_CT1Q29QSHG=');
  expect(requests).toEqual([tag]);
  const commands = await page.evaluate(() =>
    (window as Window & { dataLayer?: IArguments[] }).dataLayer?.map(
      (item) => Array.from(item) as unknown[],
    ),
  );
  expect(commands?.[0]).toEqual([
    'consent',
    'default',
    {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    },
  ]);
  expect(commands?.[1]).toEqual([
    'set',
    expect.objectContaining({ page_location: origin + '/', page_referrer: '' }),
  ]);
  expect(commands?.map((entry) => entry[0])).toEqual(['consent', 'set', 'js']);
  await page.goto(origin + '/projects/');
  await expect.poll(() => requests.length).toBe(2);
  await page.locator('#analytics-open').click();
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Turn off Google Analytics' }).click(),
  ]);
  expect(await page.evaluate(() => document.cookie)).not.toContain('_ga');
  expect(requests).toEqual([tag, tag]);
});

test('short screens open at the explanation before either choice, including on reopen', async ({
  page,
  baseURL,
}) => {
  const requests = await intercept(page, baseURL);
  await page.setViewportSize({ width: 320, height: 210 });
  await page.goto(origin);
  const open = page.locator('#analytics-open');
  const dialog = page.locator('#analytics-settings');
  for (let i = 0; i < 2; i++) {
    await open.press('Enter');
    await expect(dialog.locator('h2')).toBeFocused();
    await expect(dialog.locator('h2')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    await expect(page.locator('#analytics-choice')).toBeFocused();
    await expect(page.locator('#analytics-choice')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    await expect(page.locator('#analytics-close')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(open).toBeFocused();
  }
  expect(requests).toEqual([]);
});

test('closing the dialog or blocking storage leaves Google off', async ({ page, baseURL }) => {
  const requests = await intercept(page, baseURL);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage disabled', 'SecurityError');
      },
    });
  });
  await page.goto(origin);
  await page.locator('#analytics-open').click();
  await page
    .getByRole('dialog', { name: 'Google Analytics' })
    .getByRole('button', { name: 'Close' })
    .click();
  await expect(page.locator('#analytics-open')).toBeFocused();
  await page.locator('#analytics-open').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#analytics-open')).toBeFocused();
  await page.locator('#analytics-open').click();
  await page.locator('#analytics-choice').click();
  await expect(page.locator('#analytics-status')).toContainText('Unable to save');
  expect(requests).toEqual([]);
});

test('an open tab stops analytics when consent is withdrawn elsewhere', async ({
  page,
  context,
  baseURL,
}) => {
  const other = await context.newPage();
  const otherRequests = await intercept(other, baseURL);
  const grantingRequests = await intercept(page, baseURL);
  await other.goto(origin + '/projects/');
  await page.goto(origin);
  await page.locator('#analytics-open').click();
  await page.locator('#analytics-choice').click();
  await expect.poll(() => grantingRequests).toEqual([tag]);
  await expect.poll(() => otherRequests).toEqual([tag]);
  await Promise.all([
    page.waitForEvent('load'),
    other.waitForEvent('load'),
    page.locator('#analytics-choice').click(),
  ]);
  await other.locator('#analytics-open').click();
  await expect(other.locator('#analytics-status')).toHaveText('Off on this browser.');
  expect(otherRequests).toEqual([tag]);
  expect(grantingRequests).toEqual([tag]);
});

for (const signal of ['globalPrivacyControl', 'doNotTrack']) {
  test(signal + ' overrides saved Google consent', async ({ page, baseURL }) => {
    const requests = await intercept(page, baseURL);
    await page.addInitScript(
      ({ signal, preference }) => {
        localStorage.setItem(preference, 'allow');
        Object.defineProperty(navigator, signal, { value: signal === 'doNotTrack' ? '1' : true });
      },
      { signal, preference },
    );
    await page.goto(origin);
    await page.locator('#analytics-open').click();
    await expect(page.locator('#analytics-status')).toContainText('browser privacy settings');
    expect(requests).toEqual([]);
  });
}

test('saved consent cannot activate Google on excluded pages, unknown URLs or previews', async ({
  page,
  baseURL,
}) => {
  const requests = await intercept(page, baseURL);
  await page.addInitScript((key) => {
    localStorage.setItem(key, 'allow');
  }, preference);
  for (const path of [
    '/',
    origin + '/tools/',
    origin + '/alexandria/try/',
    origin + '/codecalc/try/',
    origin + '/no-such-path/',
  ]) {
    const response = await page.goto(path);
    const missing = path.endsWith('/no-such-path/');
    expect(response?.status()).toBe(missing ? 404 : 200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      missing ? origin + '/404/' : new URL(path, origin).href,
    );
    await expect(page.locator('.site-footer')).toBeVisible();
    await expect(page.locator('#analytics-open')).not.toBeVisible();
    expect(requests).toEqual([]);
  }
});
