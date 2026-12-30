import { expect, test, type Page } from '@playwright/test';
import { POSTHOG_CAPTURE_URL } from '../src/lib/analytics.ts';
import { STATSIG_INITIALIZE } from '../src/lib/statsig.ts';

const production = 'https://the40thieves.dev';
test.use({ serviceWorkers: 'block' });

// Serve the local Worker at the production origin in this tab only. No external
// requests, including analytics, can leave the test browser.
async function intercept(page: Page, baseURL: string | undefined) {
  if (!baseURL || new URL(baseURL).hostname !== '127.0.0.1')
    throw new Error('Local Worker required');
  const events: { event: string; distinct_id: string; properties: Record<string, unknown> }[] = [];
  const chunks: string[] = [];
  const gateRequests: string[] = [];
  await page.addInitScript(() => {
    window.PerformanceObserver = class extends PerformanceObserver {
      override observe(options?: PerformanceObserverInit) {
        if (options?.type === 'first-input')
          document.documentElement.dataset.observedInput = 'true';
        super.observe(options);
      }
    };
  });
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.pathname.startsWith('/_astro/statsig.') ||
      url.origin === new URL(STATSIG_INITIALIZE).origin
    )
      gateRequests.push(url.pathname);
    if (url.href === POSTHOG_CAPTURE_URL) {
      events.push(JSON.parse(request.postData() ?? '') as (typeof events)[number]);
      await route.fulfill({ body: '{}', headers: { 'access-control-allow-origin': production } });
    } else if (url.origin === production || url.origin === baseURL) {
      if (url.pathname.startsWith('/_astro/web-vitals.')) chunks.push(url.pathname);
      const response = await route.fetch({
        url: baseURL + url.pathname + url.search,
        maxRedirects: 0,
      });
      await route.fulfill({ response });
    } else await route.abort();
  });
  return { events, chunks, gateRequests };
}

test('the visual gates enhance keyboard focus and search only after a successful response', async ({
  page,
  baseURL,
}) => {
  await intercept(page, baseURL);
  let requests = 0;
  await page.route(STATSIG_INITIALIZE + '?*', async (route) => {
    requests++;
    expect(route.request().headers().referer).toBeUndefined();
    expect(route.request().headers().cookie).toBeUndefined();
    await route.fulfill({
      headers: { 'access-control-allow-origin': production },
      json: {
        has_updates: true,
        feature_gates: {
          hub_stronger_focus_rings: { value: true },
          hub_search_selection_marker: { value: true },
        },
        dynamic_configs: {},
        layer_configs: {},
        time: Date.now(),
      },
    });
  });
  await page.goto(production + '/');
  const configured = await page.locator('meta[name="statsig-client-key"]').count();
  test.skip(!configured && !process.env.CI, 'Build with PUBLIC_STATSIG_CLIENT_KEY to test gates');
  await expect(page.locator('html')).toHaveAttribute('data-stronger-focus', '');
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus-visible').first()).toHaveCSS('outline-width', '3px');
  await page.locator('#repo-filter').focus();
  await expect(page.locator('#filter-label')).toHaveCSS('outline-width', '3px');
  await page.locator('#search-toggle').click();
  // A short prefix keeps the match order stable while resizing. Longer
  // queries also insert asynchronous guide results during navigation.
  const input = page.locator('[cmdk-input]');
  await input.fill('ag');
  await expect(page.locator('[cmdk-item][aria-selected="true"]').first()).toHaveCSS(
    'box-shadow',
    /-5px/,
  );
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize({ width: 390, height: 580 });
  const rows = page.locator('[cmdk-item]');
  const edges = () =>
    rows.evaluateAll((items) =>
      items
        .map((item) => {
          const style = getComputedStyle(item, '::before');
          return [style.borderInlineStartWidth, style.borderInlineEndWidth].join('/');
        })
        .slice(0, 2),
    );
  await expect.poll(edges).toEqual(['4px/4px', '0px/0px']);
  await input.press('ArrowDown');
  await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect.poll(edges).toEqual(['0px/0px', '4px/4px']);
  expect(requests).toBe(1);
  expect(
    await page.evaluate(() =>
      [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((key) =>
        /statsig/i.test(key),
      ),
    ),
  ).toEqual([]);
});

async function hide(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
}

async function hideWithoutDelivery(page: Page) {
  // Start watching before dispatch, including requests delivered asynchronously.
  const sent = page.waitForRequest(POSTHOG_CAPTURE_URL, { timeout: 500 }).then(
    () => true,
    (error: unknown) => {
      if (error instanceof Error && error.name === 'TimeoutError') return false;
      throw error;
    },
  );
  await hide(page);
  expect(await sent).toBe(false);
}

test('an interaction sends numeric vitals without inputs, queries, fragments or targets', async ({
  page,
  baseURL,
}) => {
  const { events } = await intercept(page, baseURL);
  await page.goto(production + '/?utm_source=private-source#projects');
  const filter = page.locator('#repo-filter');
  await filter.fill('private-words');
  await expect(page.locator('html')).toHaveAttribute('data-observed-input', 'true');
  // Keep delivered input queued until the visibility event, as on a busy page.
  await page.evaluate(() => {
    window.requestIdleCallback = () => 0;
  });
  await page.waitForFunction(
    () => performance.getEntriesByName('first-contentful-paint').length > 0,
  );
  await filter.click();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const observer = new PerformanceObserver(() => {
          observer.disconnect();
          resolve();
        });
        observer.observe({ type: 'first-input', buffered: true });
      }),
  );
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
  await hideWithoutDelivery(page);
  expect(events).toHaveLength(2);
});

test('a hide while observers download preserves paint without inventing an interaction', async ({
  page,
  baseURL,
}) => {
  const { events, chunks } = await intercept(page, baseURL);
  const gate = Promise.withResolvers<undefined>();
  await page.route('**/_astro/web-vitals.*.js', async (route) => {
    await gate.promise;
    await route.fallback();
  });
  const download = page.waitForRequest('**/_astro/web-vitals.*.js');
  await page.goto(production + '/projects/', { waitUntil: 'domcontentloaded' });
  await download;
  await page.waitForFunction(
    () => performance.getEntriesByName('first-contentful-paint').length > 0,
  );
  try {
    await hide(page);
    await expect
      .poll(() => events.find((e) => e.event === '$web_vitals')?.properties)
      .toMatchObject({ $pathname: '/projects/', $web_vitals_FCP_value: expect.any(Number) });
  } finally {
    gate.resolve(undefined);
  }
  await expect(page.locator('html')).toHaveAttribute('data-observed-input', 'true');
  expect(chunks).toHaveLength(1);
  expect(events.filter((e) => '$web_vitals_FCP_value' in e.properties)).toHaveLength(1);
  expect(events.some((e) => '$web_vitals_INP_value' in e.properties)).toBe(false);
});

test('a restore before observer setup cannot replay the original visit', async ({
  page,
  baseURL,
}) => {
  const { events } = await intercept(page, baseURL);
  await page.route('**/_astro/web-vitals.*.js', async (route) => {
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await route.fulfill({
      contentType: 'text/javascript',
      body: `
        export const onFCP = () => {}, onLCP = () => {}, onCLS = () => {};
        export function onINP(collect) { collect({name:'INP', value:80}); }
        setTimeout(() => { document.documentElement.dataset.chunkLoaded = 'true'; }, 0);
      `,
    });
  });
  await page.goto(production + '/');
  await expect(page.locator('html')).toHaveAttribute('data-chunk-loaded', 'true');
  await hideWithoutDelivery(page);
  expect(events.map((e) => e.event)).toEqual(['$pageview']);
});

async function visibilityHistory(page: Page, states: ('visible' | 'hidden')[]) {
  await page.addInitScript((states) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: states.at(-1),
    });
    const entries: (type: string) => PerformanceEntryList =
      window.performance.getEntriesByType.bind(window.performance);
    window.performance.getEntriesByType = (type: string): PerformanceEntryList =>
      type === 'visibility-state'
        ? states.map((state, startTime) => new PerformanceMark(state, { startTime }))
        : entries(type);
  }, states);
}

test('paint after an earlier hidden state is excluded from the fallback', async ({
  page,
  baseURL,
}) => {
  const { events } = await intercept(page, baseURL);
  await visibilityHistory(page, ['hidden', 'visible']);
  await page.route('**/_astro/web-vitals.*.js', (route) => route.abort());
  await page.goto(production + '/');
  await page.waitForFunction(
    () => performance.getEntriesByName('first-contentful-paint').length > 0,
  );
  await hideWithoutDelivery(page);
  expect(events.map((e) => e.event)).toEqual(['$pageview']);
});

async function bufferedLayoutShift(page: Page) {
  await page.route('**/_astro/web-vitals.*.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        export const onFCP = () => {}, onLCP = () => {}, onINP = () => {};
        export function onCLS(collect) {
          collect({name:'CLS', value:0});
          document.documentElement.dataset.observedCls = 'true';
        }
      `,
    }),
  );
  await page.goto(production + '/');
  await expect(page.locator('html')).toHaveAttribute('data-observed-cls', 'true');
}

test('a tab hidden before setup delivers buffered values from the visible visit', async ({
  page,
  baseURL,
}) => {
  const { events } = await intercept(page, baseURL);
  await visibilityHistory(page, ['visible', 'hidden']);
  await bufferedLayoutShift(page);
  await expect.poll(() => events.some((e) => e.properties.$web_vitals_CLS_value === 0)).toBe(true);
  await hideWithoutDelivery(page);
});

test('a background start waits for a visible visit and its next hide', async ({
  page,
  baseURL,
}) => {
  const { events } = await intercept(page, baseURL);
  await visibilityHistory(page, ['hidden']);
  await bufferedLayoutShift(page);
  await hideWithoutDelivery(page);
  expect(events.map((e) => e.event)).toEqual(['$pageview']);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  await hide(page);
  await expect.poll(() => events[1]?.properties.$web_vitals_CLS_value).toBe(0);
});

test('an INP reversal is deduplicated only within its own view', async ({ page, baseURL }) => {
  const { events } = await intercept(page, baseURL);
  await page.route('**/_astro/web-vitals.*.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
      export const onFCP = () => {}, onLCP = () => {}, onCLS = () => {};
      export function onINP(collect) {
        window.addEventListener('estimate', e => collect({name:'INP', value:e.detail}));
        document.documentElement.dataset.readyForEstimate = 'true';
      }
    `,
    }),
  );
  await page.goto(production + '/');
  await expect(page.locator('html')).toHaveAttribute('data-ready-for-estimate', 'true');
  const estimate = async (values: number[], restored = false) => {
    await page.evaluate(
      ({ values, restored }) => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          value: 'visible',
        });
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
        if (restored)
          window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        for (const detail of values) window.dispatchEvent(new CustomEvent('estimate', { detail }));
      },
      { values, restored },
    );
  };
  const reports = () => events.filter((e) => e.properties.$web_vitals_INP_value === 64);
  await estimate([64]);
  await hide(page);
  await expect.poll(reports).toHaveLength(1);
  await estimate([96, 64]);
  await hideWithoutDelivery(page);
  await estimate([64], true);
  await hide(page);
  await expect.poll(reports).toHaveLength(2);
  expect(reports()[0].distinct_id).not.toBe(reports()[1].distinct_id);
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
  await hideWithoutDelivery(page);
  expect(events.map((e) => e.event)).toEqual(['$pageview']);
});

test('private routes, unknown paths and nonproduction visits never start measurement', async ({
  page,
  baseURL,
}) => {
  const { events, chunks, gateRequests } = await intercept(page, baseURL);
  for (const path of [
    '/',
    ...['/tools/', '/alexandria/try/', '/codecalc/try/', '/unknown-id/'].map(
      (path) => production + path,
    ),
  ]) {
    await page.goto(path);
    await hideWithoutDelivery(page);
    await expect(page.locator('html')).not.toHaveAttribute('data-observed-input', 'true');
  }
  expect(events).toEqual([]);
  expect(chunks).toEqual([]);
  expect(gateRequests).toEqual([]);
});

for (const property of ['globalPrivacyControl', 'doNotTrack']) {
  test(property + ' suppresses analytics before observation', async ({ page, baseURL }) => {
    const { events, chunks, gateRequests } = await intercept(page, baseURL);
    await page.addInitScript((key) => {
      Object.defineProperty(navigator, key, { value: key === 'doNotTrack' ? '1' : true });
    }, property);
    await page.goto(production + '/');
    await hideWithoutDelivery(page);
    expect(events).toEqual([]);
    expect(chunks).toEqual([]);
    expect(gateRequests).toEqual([]);
    await expect(page.locator('html')).not.toHaveAttribute('data-observed-input', 'true');
  });
}
