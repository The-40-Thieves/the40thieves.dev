import { createHash } from 'node:crypto';

import { expect, test, type Page, type Route } from '@playwright/test';

import { fakeModelContext, registered, trialToken, type PageWindow } from './webmcp-helpers.ts';

// P4-S4 acceptance, in a real browser against the built site under wrangler dev (so the
// page's `_headers` policy is the production one). No request leaves the machine: every upstream
// (the three browser-direct APIs, the relay, Turnstile, the model provider) is answered here
// with the shape the real one returns.

const PAGE = '/alexandria/try/';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-expose-headers': 'retry-after, x-quota-remaining',
};

function json(route: Route, body: unknown, status = 200, headers: Record<string, string> = {}) {
  return route.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const ARXIV_FEED = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry>
<id>http://arxiv.org/abs/2401.00001v1</id><published>2024-01-02T00:00:00Z</published>
<title>Relay result from arXiv</title><summary>An abstract that came through the relay.</summary>
<author><name>R. Elay</name></author></entry></feed>`;

interface Seen {
  mints: number;
  relayTargets: string[];
  relaySessions: string[];
  cspReports: number;
  answerBodies: string[];
}

async function mockUpstreams(
  page: Page,
  reject?: 'first' | 'always' | 'key' | 'limits' | 'cache',
): Promise<Seen> {
  const seen: Seen = {
    mints: 0,
    relayTargets: [],
    relaySessions: [],
    cspReports: 0,
    answerBodies: [],
  };

  await page.route('**/csp-report', (route) => {
    seen.cspReports += 1;
    return route.fulfill({ status: 204 });
  });
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.turnstile = {
        render(el, opts) { setTimeout(() => opts.callback('XXXX.DUMMY.TOKEN.XXXX'), 10); return 'w1'; },
        remove() {},
      };`,
    }),
  );
  await page.route('https://api.openalex.org/**', (route) =>
    json(route, {
      results: [
        {
          id: 'https://openalex.org/W1',
          doi: 'https://doi.org/10.1/direct',
          display_name: 'Direct result from OpenAlex',
          publication_year: 2023,
          authorships: [{ author: { display_name: 'D. Irect' } }],
          abstract_inverted_index: { Fetched: [0], directly: [1] },
        },
      ],
    }),
  );
  await page.route('https://api.crossref.org/**', (route) =>
    json(route, { message: { items: [] } }),
  );
  await page.route('https://www.ebi.ac.uk/**', (route) =>
    json(route, { resultList: { result: [] } }),
  );
  await page.route('https://relay.the40thieves.dev/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(request.url());
    if (url.pathname === '/v1/session') {
      expect(request.postDataJSON()).toEqual({ token: 'XXXX.DUMMY.TOKEN.XXXX' });
      seen.mints++;
      const session = seen.mints === 1 ? 'v1.e2e' : 'v1.renewed';
      return json(route, { session, expires_at: Math.floor(Date.now() / 1000) + 3600 });
    }
    const headers = request.headers();
    const target = headers['x-relay-target'] ?? '';
    seen.relayTargets.push(target);
    seen.relaySessions.push(headers['x-relay-session'] ?? '');
    const host = new URL(target).hostname;
    if (reject === 'limits' && host === 'content.guardianapis.com')
      return json(route, { error: 'not_configured' }, 503);
    if (reject === 'limits' && host === 'api.semanticscholar.org')
      return json(route, { error: 'rate_limited' }, 429);
    if (reject === 'cache' && host === 'www.courtlistener.com') return json(route, { results: [] });
    if (reject === 'cache' && host === 'api.core.ac.uk')
      return json(route, { results: [{ id: 7, title: 'Keyed work' }] });
    if (host === 'export.arxiv.org' || host === 'content.guardianapis.com') {
      if (reject === 'key') return json(route, { error: 'bad_key' }, 401);
      if (reject === 'always' || (reject === 'first' && headers['x-relay-session'] === 'v1.e2e')) {
        return json(
          route,
          { error: host === 'export.arxiv.org' ? 'session_invalid' : 'session_required' },
          401,
        );
      }
    }
    if (host === 'export.arxiv.org') {
      return route.fulfill({
        headers: { ...CORS, 'content-type': 'application/atom+xml' },
        body: ARXIV_FEED,
      });
    }
    if (host === 'api.semanticscholar.org') return json(route, { data: [] });
    if (host === 'content.guardianapis.com') {
      return json(route, { response: { results: [] } }, 200, { 'x-quota-remaining': '29' });
    }
    if (host === 'www.courtlistener.com') {
      return json(route, { error: 'quota_reached' }, 429, { 'retry-after': '7200' });
    }
    return json(route, { error: 'host_not_allowed' }, 403);
  });
  await page.route('https://api.anthropic.com/**', (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: CORS });
    seen.answerBodies.push(route.request().postData() ?? '');
    return json(route, {
      content: [{ type: 'text', text: 'Fetched directly [1], and via the relay [2].' }],
    });
  });
  // Count violations the page sees itself too: report-to may batch out of band.
  await page.addInitScript(() => {
    const store = window as unknown as { violations: string[] };
    store.violations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      store.violations.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  return seen;
}

test(
  'the provider picker supports keyboard changes and clears the previous key on mobile',
  { tag: '@provider-csp' },
  async ({ page, browserName }) => {
    await mockUpstreams(page);
    await page.setViewportSize({ width: 320, height: 640 });
    // WebKit upgrades HTTP subresources to HTTPS under the production CSP. Serve the
    // same Wrangler responses and headers on an intercepted HTTPS test origin.
    const origin = browserName === 'webkit' ? 'https://alexandria.test' : '';
    if (origin) {
      await page.route(origin + '/**', async (route) => {
        const url = new URL(route.request().url());
        const response = await page.request.get(url.pathname + url.search);
        await route.fulfill({ response });
      });
    }
    await page.goto(origin + PAGE);
    await page.getByText('Optional keys').click();
    const picker = page.getByRole('group', { name: 'Model provider' });
    const first = picker.getByRole('radio', { name: 'Anthropic' });
    await expect(first).toBeEnabled();
    await expect(first).toBeChecked();
    await page.getByLabel('Anthropic API key').fill('example-anthropic-key');
    await first.press('ArrowRight');
    await expect(picker.getByRole('radio', { name: 'OpenAI' })).toBeChecked();
    await expect(page.getByLabel('OpenAI API key')).toHaveValue('');
    await first.check();
    await expect(page.getByLabel('Anthropic API key')).toHaveValue('');
    await expect(picker.getByRole('radio')).toHaveCount(3);
    await expect(page.locator('.research-panel select')).toHaveCount(0);
    expect(
      await picker
        .locator('label')
        .evaluateAll((labels) =>
          labels.every((label) => label.getBoundingClientRect().height >= 44),
        ),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    expect(await violations(page)).toEqual([]);
  },
);

test('Add a model key focuses the selected provider after a search', async ({ page }) => {
  await mockUpstreams(page);
  await page.goto(PAGE);
  const keys = page.getByText('Optional keys');
  await keys.click();
  const provider = page.getByRole('radio', { name: 'OpenAI' });
  await provider.check();
  await keys.click();
  await page.getByLabel('Question or keywords').fill('relay test');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: 'Add a model key' }).press('Enter');
  await expect(provider).toBeFocused();
  await expect(provider).toBeInViewport();
});

async function routerTab(page: Page) {
  const opened = page.context().waitForEvent('page');
  await page.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
  const tab = await opened;
  await tab.waitForURL('https://openrouter.ai/auth?**');
  expect(await tab.evaluate(() => window.opener === null)).toBe(true);
  return tab;
}

async function setupRouter(page: Page) {
  const seen = await mockUpstreams(page);
  const exchanges: { code: string; code_verifier: string; code_challenge_method: string }[] = [];
  const answers: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.name));
  await page.context().route('https://openrouter.ai/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return json(route, {});
    if (url.pathname === '/auth') {
      const cb = new URL(url.searchParams.get('callback_url') ?? '');
      expect(cb.origin).toBe(new URL(page.url()).origin);
      expect(cb.pathname).toBe(PAGE);
      expect(cb.searchParams.get('openrouter')).toMatch(/^[\w-]{43}$/);
      expect(url.searchParams.get('code_challenge_method')).toBe('S256');
      expect(url.searchParams.has('code_verifier')).toBe(false);
      cb.searchParams.set('code', 'one-use-example');
      return route.fulfill({ contentType: 'text/html', body: `<a href="${cb.href}">Approve</a>` });
    }
    if (url.pathname === '/api/v1/auth/keys') {
      exchanges.push(JSON.parse(request.postData() ?? '{}') as (typeof exchanges)[number]);
      return json(route, { key: 'sk-or-v1-example' });
    }
    if (url.pathname === '/api/v1/chat/completions') {
      expect(request.headers()['authorization']).toBe('Bearer sk-or-v1-example');
      answers.push(request.postData() ?? '');
      return json(route, { choices: [{ message: { content: 'Research result [1]' } }] });
    }
    return route.abort();
  });
  await page.goto(PAGE);
  await expect(page.locator('astro-island[ssr] .research')).toHaveCount(0);
  await page.getByText('Optional keys').click();
  await page.getByRole('radio', { name: 'OpenRouter' }).check();
  return { seen, exchanges, answers, errors };
}

test('OpenRouter authorization keeps the question in the original tab and requires an explicit answer request', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { seen, exchanges, answers, errors } = await setupRouter(page);
  await page.locator('summary').filter({ hasText: 'Sources' }).click();
  await page.getByRole('button', { name: 'Use only direct sources' }).click();
  await page.getByLabel('Question or keywords').fill('preserved question');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Direct result from OpenAlex' })).toBeVisible();
  const tab = await routerTab(page);
  const url = new URL(tab.url());
  await tab.getByText('Approve').click();
  await expect(page.getByLabel('OpenRouter API key')).toHaveValue('sk-or-v1-example');
  expect(exchanges).toHaveLength(1);
  expect(exchanges[0]).toEqual({
    code: 'one-use-example',
    code_challenge_method: 'S256',
    code_verifier: expect.stringMatching(/^[\w-]{43}$/) as unknown,
  });
  const verifier = exchanges[0]?.code_verifier ?? '';
  expect(createHash('sha256').update(verifier).digest('base64url')).toEqual(
    url.searchParams.get('code_challenge'),
  );
  expect(JSON.stringify(exchanges)).not.toContain('preserved question');
  expect(answers).toHaveLength(0);
  await expect(page.getByLabel('Question or keywords')).toHaveValue('preserved question');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'sk-or-v1-example',
  );
  await page.getByRole('button', { name: 'Answer with citations' }).click();
  await expect(page.getByTestId('answer').getByRole('link', { name: '[1]' })).toHaveAttribute(
    'href',
    '#cite-1',
  );
  expect(answers).toHaveLength(1);
  expect(answers[0]).toContain('openai/gpt-5-mini');
  expect(answers[0]).toContain('preserved question');
  expect(await violations(page)).toEqual([]);
  expect(seen.cspReports).toBe(0);
  expect(errors).toEqual([]);
  await page.reload();
  await expect(page.locator('astro-island[ssr] .research')).toHaveCount(0);
  await page.getByText('Optional keys').click();
  await expect(page.getByRole('radio', { name: 'Anthropic' })).toBeChecked();
  await expect(page.getByLabel('Anthropic API key')).toHaveValue('');
});

test('forgetting keys during the OpenRouter exchange cancels the pending request', async ({
  page,
}) => {
  const { errors } = await setupRouter(page);
  const endpoint = 'https://openrouter.ai/api/v1/auth/keys';
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(endpoint, async (route) => {
    await held;
    await json(route, { key: 'sk-or-v1-delayed' });
  });
  await page.getByLabel('Keep my keys for this tab', { exact: false }).check();
  const tab = await routerTab(page);
  const pending = page.waitForRequest(endpoint);
  try {
    await tab.getByText('Approve').click();
    const request = await pending;
    const aborted = page.waitForEvent('requestfailed', (candidate) => candidate === request);
    await page.getByRole('button', { name: 'Forget keys' }).click();
    await aborted;
  } finally {
    release();
  }
  await expect(page.getByRole('button', { name: 'Sign in with OpenRouter' })).toBeEnabled();
  await expect(page.getByLabel('OpenRouter API key')).toHaveValue('');
  expect(await page.evaluate(() => sessionStorage.getItem('alexandria-try:keys'))).toBeNull();
  expect(errors).toEqual([]);
});

test('OpenRouter ignores callbacks after cancel, forgetting keys or changing providers', async ({
  page,
}) => {
  const { exchanges } = await setupRouter(page);
  const cancelled = await routerTab(page);
  await page.getByRole('button', { name: 'Cancel sign-in' }).click();
  const forgotten = await routerTab(page);
  await page.getByRole('button', { name: 'Forget keys' }).click();
  const changed = await routerTab(page);
  await page.getByRole('radio', { name: 'OpenAI' }).check();
  for (const tab of [cancelled, forgotten, changed]) {
    const closed = tab.waitForEvent('close');
    await tab.getByText('Approve').click();
    await closed;
  }
  await expect(page.getByLabel('OpenAI API key')).toHaveValue('');
  expect(exchanges).toHaveLength(0);
});

test('OpenRouter ignores unrelated callbacks and allows retry after a denied exchange', async ({
  page,
}) => {
  const { exchanges, errors } = await setupRouter(page);
  const first = await routerTab(page);
  const wrong = new URL(page.url());
  wrong.searchParams.set('openrouter', 'a'.repeat(43));
  wrong.searchParams.set('code', 'unrelated');
  // Use a script-opened tab, just like the real flow. A normal tab cannot close itself.
  const opened = page.context().waitForEvent('page');
  await page.evaluate((target) => {
    window.open(target, '_blank', 'noopener,noreferrer');
  }, wrong.href);
  const unrelated = await opened;
  if (!unrelated.isClosed()) await unrelated.waitForEvent('close');
  await expect(page.getByRole('button', { name: 'Cancel sign-in' })).toBeVisible();
  expect(exchanges).toHaveLength(0);
  await page.route(
    'https://openrouter.ai/api/v1/auth/keys',
    (route) => json(route, { error: 'invalid code' }, 400),
    { times: 1 },
  );
  await first.getByText('Approve').click();
  await expect(page.getByText('Could not connect.', { exact: false })).toBeVisible();
  const next = await routerTab(page);
  await next.getByText('Approve').click();
  await expect(page.getByLabel('OpenRouter API key')).toHaveValue('sk-or-v1-example');
  expect(exchanges).toHaveLength(1);
  await page.getByLabel('Keep my keys for this tab', { exact: false }).check();
  await page.reload();
  await page.getByText('Optional keys').click();
  await expect(page.getByLabel('OpenRouter API key')).toHaveValue('sk-or-v1-example');
  await page.getByRole('radio', { name: 'OpenAI' }).check();
  await expect(page.getByLabel('OpenAI API key')).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain(
    'sk-or-v1-example',
  );
  expect(errors).toEqual([]);
});

test('manual OpenRouter keys work without tab sharing and a blocked model request explains the failure', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
  });
  const { exchanges } = await setupRouter(page);
  await expect(
    page.getByText('Sign-in needs browser tab sharing.', { exact: false }),
  ).toBeVisible();
  await page.getByLabel('OpenRouter API key').fill('sk-or-v1-example');
  await page.getByLabel('Question or keywords').fill('manual input');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.route('https://openrouter.ai/api/v1/chat/completions', (route) => route.abort());
  await page.getByRole('button', { name: 'Answer with citations' }).click();
  await expect(page.getByRole('alert')).toContainText('The browser could not reach OpenRouter');
  expect(exchanges).toHaveLength(0);
});

test('a blocked sign-in expires and offers a fresh attempt', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    window.open = () => null;
  });
  const { exchanges } = await setupRouter(page);
  await page.getByRole('button', { name: 'Sign in with OpenRouter' }).click();
  await expect(page.getByRole('button', { name: 'Cancel sign-in' })).toBeVisible();
  await page.clock.fastForward(301_000);
  await expect(page.getByText('Sign-in expired.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with OpenRouter' })).toBeEnabled();
  expect(exchanges).toHaveLength(0);
});

test('a failed setup after expiry explains both events and offers a working retry', async ({
  page,
}) => {
  await page.clock.install();
  const { exchanges } = await setupRouter(page);
  const abandoned = await routerTab(page);
  await abandoned.close();
  await page.evaluate(() => {
    Object.defineProperty(crypto.subtle, 'digest', {
      configurable: true,
      value: () => {
        Reflect.deleteProperty(crypto.subtle, 'digest');
        throw new Error('Browser unavailable during setup');
      },
    });
  });
  await page.clock.fastForward(301_000);
  await expect(
    page.getByText('Sign-in expired. Could not prepare sign-in.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry setup' }).click();
  const tab = await routerTab(page);
  await tab.getByText('Approve').click();
  await expect(page.getByLabel('OpenRouter API key')).toHaveValue('sk-or-v1-example');
  expect(exchanges).toHaveLength(1);
});

test('an unavailable callback channel clears the one-time code and explains recovery', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
  });
  await page.goto(PAGE + '?openrouter=' + 'b'.repeat(43) + '&code=test-code');
  await expect(page.getByRole('alert')).toContainText('Return to the original tab');
  expect(new URL(page.url()).search).toBe('');
  expect(await page.locator('body').innerText()).not.toContain('test-code');
});

async function violations(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { violations: string[] }).violations);
}

for (const [width, font] of [
  [390, 'inter-core'],
  [800, 'inter-core'],
  [801, 'inter-latin'],
] as const) {
  test(`Alexandria discovers styles before the ${font} preload at ${String(width)}px`, async ({
    page,
  }) => {
    const requests: string[] = [];
    const styles: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/fonts/inter-')) requests.push(path);
      if (request.resourceType() === 'stylesheet') styles.push(path);
    });
    await page.setViewportSize({ width, height: 800 });
    await page.goto(PAGE);
    const order = await page
      .locator('link[rel="stylesheet"], link[rel="preload"][as="font"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('rel')));
    // The intro travels with the HTML. Only the shared site CSS should block paint.
    expect(order).toEqual(['stylesheet', 'preload', 'preload']);
    const sheet = await page.locator('link[rel="stylesheet"]').getAttribute('href');
    if (!sheet) throw new Error('Missing site stylesheet');
    const hint = page.locator('head link[rel="preload"][as="style"]');
    await expect(hint).toHaveAttribute('href', sheet);
    expect(await hint.evaluate((link) => link.matches('head script ~ link'))).toBe(false);
    expect(styles).toEqual([sheet]);
    await expect(page.locator('.page-intro .peaks')).toHaveCSS('position', 'absolute');
    await expect(
      page.locator(`link[rel="preload"][as="font"][href="/fonts/${font}.woff2"]`),
    ).toHaveCount(1);
    await page.evaluate(() => document.fonts.ready);
    expect(requests).toEqual([`/fonts/${font}.woff2`]);
  });
}

test('the page carries the enforcing, reporting policy from _headers', async ({ request }) => {
  const response = await request.get(PAGE);
  expect(response.status()).toBe(200);
  const csp = response.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain('report-uri /csp-report');
  expect(csp).not.toContain('posthog');
  expect(response.headers()['reporting-endpoints']).toBe('csp-endpoint="/csp-report"');
});

test('landscape search becomes usable below the fold without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const seen = await mockUpstreams(page);
  await page.goto(PAGE);
  const field = page.getByLabel('Question or keywords');
  await expect(field).toBeAttached();
  await expect(field).not.toBeInViewport();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  // report-to may batch delivery. Check the page's own violation events too.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            resolve();
          }),
        );
      }),
  );
  expect(await violations(page)).toEqual([]);
  expect(seen.cspReports).toBe(0);
});

for (const name of ['Search', 'Solar power']) {
  test(`pressing disabled ${name} starts loading before paint without submitting`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const seen = await mockUpstreams(page);
    const now = new Date('2026-12-28T12:00:00Z');
    await page.clock.install({ time: now });
    await page.clock.pauseAt(new Date(now.getTime() + 5000));
    await page.addInitScript(() => {
      window.PerformanceObserver = class extends PerformanceObserver {
        override observe(options?: PerformanceObserverInit) {
          if (options?.type !== 'paint') super.observe(options);
        }
      };
    });
    await page.goto(PAGE);
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeDisabled();
    const box = await button.boundingBox();
    if (!box) throw new Error('Missing button');
    const loaded = page.waitForRequest('**/_astro/TryApp.*.js');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await loaded;
    await page.clock.resume();
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
    await expect(page.getByLabel('Question or keywords')).toHaveValue('');
    expect(seen.mints).toBe(0);
  });
}

test('search survives the first module request failing', async ({ page }) => {
  await mockUpstreams(page);
  let attempts = 0;
  await page.route('**/_astro/TryApp.*.js*', (route) =>
    ++attempts === 1 ? route.abort() : route.continue(),
  );
  await page.goto(PAGE);
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
  expect(attempts).toBe(2);
});

test('mobile keeps a question typed before the search app loads', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const seen = await mockUpstreams(page);
  let resume!: () => void;
  const paused = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route('**/_astro/TryApp.*.js', async (route) => {
    await paused;
    await route.continue();
  });
  const field = page.getByLabel('Question or keywords');
  const submit = page.getByRole('button', { name: 'Search', exact: true });
  try {
    await page.goto(PAGE, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('astro-island[ssr] .research')).toBeVisible();
    await expect(submit).toBeDisabled();
    await field.fill('early question');
  } finally {
    resume();
  }
  await expect(submit).toBeEnabled();
  await expect(field).toHaveValue('early question');
  await expect(field).toBeFocused();
  await page.locator('summary').filter({ hasText: 'Sources' }).click();
  await page.getByRole('button', { name: 'Use only direct sources' }).click();
  const direct = page.waitForRequest(
    (request) => new URL(request.url()).hostname === 'api.openalex.org',
  );
  await field.press('Enter');
  expect(new URL((await direct).url()).searchParams.get('search')).toBe('early question');
  await expect(page.getByRole('link', { name: 'Direct result from OpenAlex' })).toBeVisible();
  expect(seen.mints).toBe(0);
  await expect(page.locator('[aria-labelledby="results-heading"]')).toHaveAttribute(
    'aria-busy',
    'false',
  );
  expect(await violations(page)).toEqual([]);
  expect(seen.cspReports).toBe(0);
});

test('the page and WebMCP share the OpenAlex wait without suppressing other sources', async ({
  page,
}) => {
  const seen = await mockUpstreams(page);
  await fakeModelContext(page);
  await trialToken(page, true);
  await page.route('**/mcp/webmcp', (route) => json(route, { enabled: true, tools: [] }));
  const start = Date.UTC(2026, 11, 28, 12);
  await page.clock.setFixedTime(new Date(start));
  let requests = 0;
  await page.route('https://api.openalex.org/**', (route) => {
    requests++;
    return requests === 1 ? json(route, {}, 429, { 'retry-after': '32' }) : route.fallback();
  });
  await page.route('https://api.crossref.org/**', (route) =>
    json(route, { message: { items: [{ DOI: '10.1000/test', title: ['Available paper'] }] } }),
  );
  await page.goto(PAGE);
  await expect.poll(async () => (await registered(page)).length).toBe(2);
  await page.locator('summary').filter({ hasText: 'Sources' }).click();
  await page.getByRole('button', { name: 'Use only direct sources' }).click();
  const field = page.getByLabel('Question or keywords');
  await field.fill('public sources');
  const search = page.getByRole('button', { name: 'Search', exact: true });
  const row = page.locator('[data-source="openalex"]');
  await search.click();
  const retryAt = new Date(start + 32_000).toISOString();
  await expect(row.locator('time')).toHaveAttribute('datetime', retryAt);
  await expect(page.getByText('Available paper')).toBeVisible();
  const output = await page.evaluate(() =>
    (window as unknown as PageWindow).__webmcp[0]?.tool.execute({ query: 'another paper' }),
  );
  expect(output).toMatchObject({ unavailable: ['openalex'], retryAt: { openalex: retryAt } });
  await page.clock.setFixedTime(new Date(start + 31_999));
  await field.fill('next topic');
  await search.click();
  await expect(search).toBeEnabled();
  await expect(row.locator('time')).toHaveAttribute('datetime', retryAt);
  expect(requests).toBe(1);
  await page.clock.setFixedTime(new Date(start + 32_000));
  await search.click();
  await expect(page.getByRole('link', { name: 'Direct result from OpenAlex' })).toBeVisible();
  await expect(row.locator('time')).toHaveCount(0);
  expect(requests).toBe(2);
  expect(seen.mints).toBe(0);
});

test('a later OpenAlex response extends the visible deadline and tool guidance', async ({
  page,
}) => {
  await mockUpstreams(page);
  await fakeModelContext(page);
  await trialToken(page, true);
  await page.route('**/mcp/webmcp', (route) => json(route, { enabled: true, tools: [] }));
  await page.clock.setFixedTime(new Date('2026-12-28T12:00:00Z'));
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://api.openalex.org/**', async (route) => {
    const tool = new URL(route.request().url()).searchParams.get('search') === 'tool';
    if (tool) await held;
    await json(route, {}, 429, { 'retry-after': tool ? '120' : '32' });
  });
  await page.goto(PAGE);
  await expect.poll(async () => (await registered(page)).length).toBe(2);
  await page.locator('summary').filter({ hasText: 'Sources' }).click();
  await page.getByRole('button', { name: 'Use only direct sources' }).click();
  await page.getByLabel('Question or keywords').fill('form');
  const started = page.waitForRequest('https://api.openalex.org/**');
  const pending = page.evaluate(() =>
    (window as unknown as PageWindow).__webmcp[0]?.tool.execute({ query: 'tool' }),
  );
  const time = page.locator('[data-source="openalex"] time');
  const form = async () => {
    try {
      await started;
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      await expect(time).toHaveAttribute('datetime', '2026-12-28T12:00:32.000Z');
    } finally {
      release();
    }
  };
  const [output] = await Promise.all([pending, form()]);
  const later = '2026-12-28T12:02:00.000Z';
  expect(output).toMatchObject({ retryAt: { openalex: later } });
  await expect(time).toHaveAttribute('datetime', later);
});

test('a direct source outage keeps other results visible and retries without the relay', async ({
  page,
}) => {
  const seen = await mockUpstreams(page);
  await page.route('https://www.ebi.ac.uk/**', (route) => json(route, {}, 503), { times: 1 });
  await page.goto(PAGE);
  await page.locator('summary').filter({ hasText: 'Sources' }).click();
  await page.getByRole('button', { name: 'Use only direct sources' }).click();
  await page.getByLabel('Question or keywords').fill('public sources');
  const search = page.getByRole('button', { name: 'Search', exact: true });
  const status = page.locator('[data-source="europmc"]');
  await search.click();
  await expect(status).toContainText('temporarily unavailable (503)');
  await expect(status).not.toContainText('relay');
  await expect(page.getByRole('link', { name: 'Direct result from OpenAlex' })).toBeVisible();
  await search.click();
  await expect(status).toContainText('0 results');
  expect(seen.mints).toBe(0);
});

test('a challenge script that fails to initialize can load on the next search', async ({
  page,
}) => {
  const seen = await mockUpstreams(page);
  await page.route(
    'https://challenges.cloudflare.com/**',
    (route) => route.fulfill({ contentType: 'text/javascript', body: '/* no API */' }),
    { times: 1 },
  );
  await page.goto(PAGE);
  await expect(page.locator('astro-island[ssr] .research')).toHaveCount(0);
  await page.getByLabel('Question or keywords').fill('retry after script failure');
  const submit = page.getByRole('button', { name: 'Search', exact: true });
  await submit.click();
  await expect(page.locator('[data-source="guardian"]')).toContainText('Turnstile did not start');
  expect(seen.mints).toBe(0);
  await submit.click();
  await expect(page.getByRole('link', { name: 'Relay result from arXiv' })).toBeVisible();
  expect(seen.mints).toBe(1);
});

test('a stalled renewal times out and frees the widget for the next search', async ({ page }) => {
  test.setTimeout(45_000);
  const seen = await mockUpstreams(page, 'first');
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `let calls = 0;
        window.turnstile = {
          render(el, opts) {
            const widget = document.createElement('span');
            widget.id = 'challenge-' + ++calls;
            el.appendChild(widget);
            if (calls !== 2) setTimeout(() => opts.callback('XXXX.DUMMY.TOKEN.XXXX'), 10);
            return widget.id;
          },
          remove(id) { document.getElementById(id)?.remove(); }
        };`,
    }),
  );
  await page.goto(PAGE);
  await expect(page.locator('astro-island[ssr] .research')).toHaveCount(0);
  await page.getByLabel('Question or keywords').fill('interrupted challenge');
  const submit = page.getByRole('button', { name: 'Search', exact: true });
  await submit.click();
  await expect(page.locator('#challenge-2')).toHaveCount(1);
  await expect(page.locator('[data-source="guardian"]')).toContainText('No answer in time', {
    timeout: 24_000,
  });
  await expect(page.locator('#challenge-2')).toHaveCount(0);
  expect(seen.mints).toBe(1);
  await submit.click();
  await expect(page.getByRole('link', { name: 'Relay result from arXiv' })).toBeVisible();
  expect(seen.mints).toBe(2);
});

for (const reject of ['first', 'always', 'key'] as const) {
  test(`parallel relay requests share one renewal only for session refusals (${reject})`, async ({
    page,
  }) => {
    const seen = await mockUpstreams(page, reject);
    await page.goto(PAGE);
    await expect(page.locator('astro-island[ssr] .research')).toHaveCount(0);
    await page.getByLabel('Question or keywords').fill('network change');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
    if (reject === 'first') {
      await expect(page.getByRole('link', { name: 'Relay result from arXiv' })).toBeVisible();
      await expect(page.locator('[data-source="guardian"]')).toContainText('0 results');
    } else {
      await expect(page.locator('[data-source="guardian"]')).toContainText('Refused');
    }
    expect(seen.mints).toBe(reject === 'key' ? 1 : 2);
    expect(seen.relaySessions.filter((s) => s === 'v1.renewed')).toHaveLength(
      reject === 'key' ? 0 : 2,
    );
  });
}

for (const [provider, label, endpoint] of [
  ['anthropic', 'Anthropic', 'https://api.anthropic.com/v1/messages'],
  ['openai', 'OpenAI', 'https://api.openai.com/v1/chat/completions'],
  ['openrouter', 'OpenRouter', 'https://openrouter.ai/api/v1/chat/completions'],
] as const) {
  test(`a full session: ${label} cites direct and relay results without retaining keys`, async ({
    page,
  }) => {
    await fullSession(page, provider, label, endpoint);
  });
}

async function fullSession(page: Page, provider: string, label: string, endpoint: string) {
  const modelKey =
    provider === 'openrouter'
      ? 'sk-or-v1-example'
      : provider === 'anthropic'
        ? 'sk-ant-e2e-visitor-key'
        : 'sk-proj-fixture';
  const destinations: string[] = [];
  page.on('request', (request) => {
    const headers = request.headers();
    if (Object.values(headers).some((value) => value.includes(modelKey)))
      destinations.push(request.url());
    if (request.url().includes(modelKey) || request.postData()?.includes(modelKey))
      destinations.push('unexpected key in URL or body');
  });
  // Fail closed even if a new provider endpoint is added without a fixture.
  await page.route('https://**', (route) => route.abort());
  const seen = await mockUpstreams(page);
  if (provider !== 'anthropic') {
    await page.route(endpoint, (route) => {
      if (route.request().method() === 'OPTIONS') return json(route, {});
      seen.answerBodies.push(route.request().postData() ?? '');
      return json(route, {
        choices: [{ message: { content: 'Fetched directly [1], and via the relay [2].' } }],
      });
    });
  }
  await page.goto(PAGE);
  await page.getByText('Optional keys').click();
  const selector = page.getByRole('radio', { name: label });
  const key = page.getByLabel(`${label} API key`);
  await selector.check();
  await key.fill(modelKey);
  await page.getByLabel('CORE API key', { exact: false }).fill('core-e2e-key');
  await page.getByLabel('Question or keywords').fill('relay test');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(page.getByRole('link', { name: 'Direct result from OpenAlex' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Relay result from arXiv' })).toBeVisible();
  await expect(page.locator('[data-source="courtlistener"]')).toContainText('resets in about 2 h');
  await expect(page.locator('[data-source="guardian"]')).toContainText('0 results');

  // The relay saw the minted session and the visitor's CORE key only on the CORE call.
  expect(new Set(seen.relaySessions)).toEqual(new Set(['v1.e2e']));
  expect(seen.relayTargets.map((target) => new URL(target).hostname).sort()).toEqual([
    'api.core.ac.uk',
    'api.semanticscholar.org',
    'content.guardianapis.com',
    'export.arxiv.org',
    'www.courtlistener.com',
  ]);

  await page
    .locator('summary', { hasText: /^Read$/ })
    .first()
    .click();
  await expect(page.getByText('Fetched directly', { exact: true })).toBeVisible();

  expect(destinations).toEqual([]);
  expect(seen.answerBodies).toHaveLength(0);
  await page.getByRole('button', { name: 'Answer with citations' }).click();
  const answer = page.getByTestId('answer');
  await expect(answer).toContainText('Fetched directly');
  await expect(answer.getByRole('link', { name: '[1]' })).toHaveAttribute('href', '#cite-1');
  await expect(answer.locator('#cite-1')).toContainText('Direct result from OpenAlex');
  await expect(answer.getByRole('link', { name: '[2]' })).toHaveAttribute('href', '#cite-2');
  await expect(answer.locator('#cite-2')).toContainText('Relay result from arXiv');
  expect(seen.answerBodies).toHaveLength(1);
  expect(seen.answerBodies[0]).toContain('Relay result from arXiv');
  expect(seen.answerBodies[0]).not.toContain('core-e2e-key');
  expect(destinations).toEqual([endpoint]);
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(stored).not.toContain(modelKey);
  expect(stored).not.toContain('core-e2e-key');

  expect(await violations(page)).toEqual([]);
  await page.reload();
  await page.getByText('Optional keys').click();
  await selector.check();
  await expect(key).toHaveValue('');
  await expect(page.getByLabel('CORE API key', { exact: false })).toHaveValue('');
  expect(seen.cspReports).toBe(0);
}

test('a reload without the opt-in forgets the key; with it the tab keeps it', async ({ page }) => {
  await mockUpstreams(page);
  await page.goto(PAGE);
  await page.getByText('Optional keys').click();
  const key = page.getByLabel('Anthropic API key');
  await key.fill('sk-ant-forget-me');
  await page.reload();
  await page.getByText('Optional keys').click();
  await expect(page.getByLabel('Anthropic API key')).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('sk-ant');

  await page.getByLabel('Anthropic API key').fill('sk-ant-keep-me');
  await page.getByLabel('Keep my keys for this tab', { exact: false }).check();
  await page.reload();
  await page.getByText('Optional keys').click();
  await expect(page.getByLabel('Anthropic API key')).toHaveValue('sk-ant-keep-me');

  await page.getByRole('button', { name: 'Forget keys' }).click();
  await page.reload();
  await page.getByText('Optional keys').click();
  await expect(page.getByLabel('Anthropic API key')).toHaveValue('');
  expect(await violations(page)).toEqual([]);
});

test('browser search matches direct results and reads only the latest tool abstracts', async ({
  page,
}) => {
  const seen = await mockUpstreams(page);
  await fakeModelContext(page);
  await trialToken(page, true);
  await page.route('**/mcp/webmcp', (route) =>
    json(route, {
      enabled: true,
      tools: [{ name: 'get_install', description: 'Install', inputSchema: { type: 'object' } }],
    }),
  );
  const calls: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/mcp' || request.headers()['authorization']) calls.push(url.pathname);
  });
  await page.goto(PAGE);
  await expect
    .poll(async () => (await registered(page)).map((t) => t.name))
    .toEqual(['search_library', 'read_source']);
  await page.getByText('Optional keys').click();
  await page.getByLabel('CORE API key', { exact: false }).fill('core-e2e-key');
  await page.locator('summary').filter({ hasText: 'Sources' }).click();
  await page.getByRole('button', { name: 'Use only direct sources' }).click();
  await page.getByLabel('Question or keywords').fill('open access');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const link = page.getByRole('link', { name: 'Direct result from OpenAlex' });
  await expect(link).toBeVisible();
  const output = await page.evaluate(async () => {
    const tools = (window as unknown as PageWindow).__webmcp;
    const execute = (name: string, args: unknown) => {
      const entry = tools.find((row) => row.tool.name === name);
      if (!entry) throw new Error('Missing tool ' + name);
      return entry.tool.execute(args);
    };
    const search = () => execute('search_library', { query: 'open access' });
    const first = (await search()) as { results: { reference: string }[] };
    const reference = first.results[0]?.reference;
    const read = await execute('read_source', { reference });
    await search();
    return {
      first,
      read,
      expired: await execute('read_source', { reference }),
      invalid: await execute('read_source', { reference: 'https://example.org' }),
      unexpected: await execute('search_library', { query: 'x', key: 'x' }),
    };
  });
  expect(output.first.results).toEqual([
    expect.objectContaining({
      title: await link.innerText(),
      url: await link.getAttribute('href'),
    }),
  ]);
  expect(output.read).toMatchObject({ source: 'openalex', snippet: 'Fetched directly' });
  for (const result of [output.expired, output.invalid, output.unexpected])
    expect(result).toMatchObject({ isError: true });
  expect(seen.mints).toBe(0);
  expect(calls).toEqual([]);
  expect(await violations(page)).toEqual([]);
});

test('a key change cannot restore a keyed result or skip a newly available source', async ({
  page,
}) => {
  await mockUpstreams(page, 'cache');
  await page.goto(PAGE);
  await page.getByText('Optional keys').click();
  const key = page.getByLabel('CORE API key', { exact: false });
  await page.getByLabel('Question or keywords').fill('public works');
  const search = page.getByRole('button', { name: 'Search', exact: true });
  for (const value of ['', 'core-e2e-key', '']) {
    await key.fill(value);
    await search.click();
    await expect(search).toBeEnabled();
    await expect(page.locator('[data-source="core"]')).toContainText(
      value ? '1 result' : 'Needs your CORE',
    );
    await expect(page.getByText('Keyed work')).toHaveCount(value ? 1 : 0);
  }
});

for (const theme of ['dark', 'light'] as const) {
  test(`distinguish unavailable, throttled and exhausted sources in ${theme} mode`, async ({
    page,
  }) => {
    await mockUpstreams(page, 'limits');
    await page.goto(PAGE);
    await page.locator('html').evaluate((el, value) => {
      el.setAttribute('data-theme', value);
    }, theme);
    await page.getByLabel('Question or keywords').fill('public works');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.locator('[data-source="guardian"]')).toContainText('Not configured');
    await expect(page.locator('[data-source="courtlistener"]')).toContainText(
      'resets in about 2 h',
    );
    await expect(page.locator('[data-source="semanticscholar"]')).toContainText(
      'Too many requests',
    );
    await expect(page.getByRole('link', { name: 'Direct result from OpenAlex' })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}
