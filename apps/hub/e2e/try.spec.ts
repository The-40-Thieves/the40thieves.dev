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

async function violations(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { violations: string[] }).violations);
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

test('a full session: search with a visitor key, results from a direct and a relay source, a cited answer, no CSP report', async ({
  page,
}) => {
  const seen = await mockUpstreams(page);
  await page.goto(PAGE);
  await page.getByText('Optional keys').click();
  await page.getByLabel('Anthropic API key').fill('sk-ant-e2e-visitor-key');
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

  await page.getByRole('button', { name: 'Answer with citations' }).click();
  const answer = page.getByTestId('answer');
  await expect(answer).toContainText('Fetched directly');
  await expect(answer.getByRole('link', { name: '[1]' })).toHaveAttribute('href', '#cite-1');
  await expect(answer.locator('#cite-1')).toContainText('Direct result from OpenAlex');
  expect(seen.answerBodies).toHaveLength(1);
  expect(seen.answerBodies[0]).toContain('Relay result from arXiv');

  expect(await violations(page)).toEqual([]);
  expect(seen.cspReports).toBe(0);
});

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
