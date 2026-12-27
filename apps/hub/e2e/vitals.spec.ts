import { expect, test, type Page } from '@playwright/test';
import { POSTHOG_CAPTURE_URL } from '../src/lib/analytics.ts';

const production = 'https://the40thieves.dev';

// Serve the local Worker at the production origin in this tab only. No external
// requests, including analytics, can leave the test browser.
async function intercept(page: Page, baseURL: string | undefined) {
  if (!baseURL || new URL(baseURL).hostname !== '127.0.0.1')
    throw new Error('Local Worker required');
  const events: { event: string; distinct_id: string; properties: Record<string, unknown> }[] = [];
  const chunks: string[] = [];
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.href === POSTHOG_CAPTURE_URL) {
      events.push(JSON.parse(request.postData() ?? '') as (typeof events)[number]);
      await route.fulfill({ body: '{}', headers: { 'access-control-allow-origin': production } });
    } else if (url.origin === production || url.origin === baseURL) {
      if (url.pathname.startsWith('/_astro/vitals.')) chunks.push(url.pathname);
      const response = await route.fetch({
        url: baseURL + url.pathname + url.search,
        maxRedirects: 0,
      });
      await route.fulfill({ response });
    } else await route.abort();
  });
  return { events, chunks };
}

async function hide(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
}

test('an interaction sends numeric vitals without inputs, queries, fragments or targets', async ({
  page,
  baseURL,
}) => {
  const { events } = await intercept(page, baseURL);
  await page.goto(production + '/?utm_source=private-source#projects');
  const filter = page.locator('#repo-filter');
  await filter.fill('private-words');
  await page.waitForFunction(
    () => performance.getEntriesByName('first-contentful-paint').length > 0,
  );
  await filter.click();
  await page.waitForFunction(() => performance.getEntriesByType('first-input').length > 0);
  await hide(page);
  await expect.poll(() => events.map((e) => e.event)).toEqual(['$pageview', '$web_vitals']);
  const event = events[1];
  expect(event.distinct_id).toEqual(events[0].distinct_id);
  expect(event.properties).toEqual({
    $host: 'the40thieves.dev',
    $pathname: '/',
    $lib: 'the40thieves-hub',
    $process_person_profile: false,
    $web_vitals_FCP_value: expect.any(Number),
    $web_vitals_LCP_value: expect.any(Number),
    $web_vitals_INP_value: expect.any(Number),
    $web_vitals_CLS_value: expect.any(Number),
  });
  await hide(page);
  await page.goto(production + '/tools/');
  expect(events).toHaveLength(2);
});

test('a read-only visit never manufactures an interaction', async ({ page, baseURL }) => {
  const { events } = await intercept(page, baseURL);
  await page.goto(production + '/projects/');
  await page.waitForFunction(
    () => performance.getEntriesByName('first-contentful-paint').length > 0,
  );
  await hide(page);
  await expect
    .poll(() => events.find((e) => e.event === '$web_vitals')?.properties)
    .toMatchObject({
      $pathname: '/projects/',
      $web_vitals_FCP_value: expect.any(Number),
    });
  expect(events[1]?.properties).not.toHaveProperty('$web_vitals_INP_value');
});

test('a privacy signal set after paint prevents delivery', async ({ page, baseURL }) => {
  const { events } = await intercept(page, baseURL);
  await page.goto(production + '/projects/');
  await expect.poll(() => events.map((e) => e.event)).toEqual(['$pageview']);
  await page.waitForFunction(
    () => performance.getEntriesByName('first-contentful-paint').length > 0,
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
  });
  await hide(page);
  await page.goto('/');
  expect(events.map((e) => e.event)).toEqual(['$pageview']);
});

test('private routes, unknown paths and nonproduction visits never start measurement', async ({
  page,
  baseURL,
}) => {
  const { events, chunks } = await intercept(page, baseURL);
  for (const path of [
    '/',
    ...['/tools/', '/alexandria/try/', '/codecalc/try/', '/unknown-id/'].map(
      (path) => production + path,
    ),
  ]) {
    await page.goto(path);
    await hide(page);
  }
  expect(events).toEqual([]);
  expect(chunks).toEqual([]);
});

for (const property of ['globalPrivacyControl', 'doNotTrack']) {
  test(property + ' suppresses analytics before the library loads', async ({ page, baseURL }) => {
    const { events, chunks } = await intercept(page, baseURL);
    await page.addInitScript((key) => {
      Object.defineProperty(navigator, key, { value: key === 'doNotTrack' ? '1' : true });
    }, property);
    await page.goto(production + '/');
    await hide(page);
    expect(events).toEqual([]);
    expect(chunks).toEqual([]);
  });
}
