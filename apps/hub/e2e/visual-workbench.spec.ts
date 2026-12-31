import { test, expect } from '@playwright/test';
for (const slug of ['audio-forge', 'reliquary-tc']) {
  test('private playground in ' + slug, async ({ page, baseURL }) => {
    const hub = 'https://the40thieves.dev',
      box = 'https://sandbox.the40thieves.dev';
    const sent: string[] = [];
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      const base =
        url.origin === hub ? baseURL : url.origin === box ? 'http://127.0.0.1:8968' : null;
      if (!base) return route.abort();
      if (route.request().method() !== 'GET') sent.push(url.pathname);
      return route.fulfill({
        response: await route.fetch({ url: base + url.pathname + url.search, maxRedirects: 0 }),
      });
    });
    await page.goto(hub + '/' + slug + '/');
    await expect(page.locator('.lab iframe')).toHaveCount(0);
    await page.locator('.lab summary').click();
    const frame = page.frameLocator('.lab iframe');
    await expect(frame.locator('html')).toHaveAttribute('data-theme', 'dark');
    // Position the cross-origin frame before switching themes. An automatic scroll
    // during the first click can cause Chromium to discard that input.
    await page.locator('.lab iframe').scrollIntoViewIfNeeded();
    const control = frame.locator(slug === 'audio-forge' ? 'button' : 'input');
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeInViewport({ ratio: 1 });
    if (slug === 'audio-forge') await control.click({ trial: true });
    // A crossfade can hide the first input behind a snapshot of the iframe.
    await page.evaluate(() => {
      if (!Reflect.has(document, 'startViewTransition')) return;
      const original = document.startViewTransition.bind(document);
      document.startViewTransition = (options) => {
        document.documentElement.dataset.labSnapshot = 'true';
        return original(options);
      };
    });
    // Click the visible sticky header without scrolling back to its document position.
    const toggle = await page.locator('#theme-toggle').boundingBox();
    if (!toggle) throw new Error('Theme switch is hidden');
    const top = await page.evaluate(() => scrollY);
    await page.mouse.click(toggle.x + toggle.width / 2, toggle.y + toggle.height / 2);
    await expect(frame.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => scrollY)).toBe(top);
    await expect(page.locator('html')).not.toHaveAttribute('data-lab-snapshot', 'true');
    if (slug === 'audio-forge') {
      const master = await frame.getByRole('button', { name: 'Master audio' }).boundingBox();
      if (!master) throw new Error('Master audio is hidden');
      await page.mouse.click(master.x + master.width / 2, master.y + master.height / 2);
      await expect(frame.locator('output')).toContainText('Ready · 30.0 s', { timeout: 20000 });
      await expect(frame.locator('audio')).toHaveAttribute('src', /^blob:/);
      const download = page.waitForEvent('download');
      await frame.getByRole('link', { name: 'Save WAV' }).click();
      const wav = await download;
      expect(wav.suggestedFilename()).toBe('master.wav');
      expect(await wav.failure()).toBeNull();
      await frame.locator('input').setInputFiles(await wav.path());
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText('Ready · 30.0 s', { timeout: 20000 });
      // Windows extensible mono PCM, one second at 44.1 kHz.
      await frame.locator('input').evaluate((input: HTMLInputElement) => {
        const data = new DataView(new ArrayBuffer(68 + 88212));
        const tag = (i: number, value: string) => {
          new Uint8Array(data.buffer, i, 4).set(new TextEncoder().encode(value));
        };
        tag(0, 'RIFF');
        tag(8, 'WAVE');
        tag(12, 'fmt ');
        tag(60, 'data');
        data.setUint32(4, data.byteLength - 8, true);
        data.setUint32(16, 40, true);
        data.setUint16(20, 65534, true);
        data.setUint16(22, 1, true);
        data.setUint32(24, 44100, true);
        data.setUint32(28, 88200, true);
        data.setUint16(32, 2, true);
        data.setUint16(34, 16, true);
        data.setUint16(36, 22, true);
        data.setUint16(38, 16, true);
        data.setUint32(40, 4, true);
        new Uint8Array(data.buffer, 44, 16).set([
          1, 0, 0, 0, 0, 0, 16, 0, 128, 0, 0, 170, 0, 56, 155, 113,
        ]);
        data.setUint32(64, 88212, true);
        data.setInt16(data.byteLength - 4, -32768, true);
        data.setInt16(data.byteLength - 2, 32767, true);
        for (let f = 0; f < 44100; f++)
          data.setInt16(
            68 + 2 * f,
            Math.round(7000 * Math.sin((f * 440 * 2 * Math.PI) / 44100)),
            true,
          );
        const transfer = new DataTransfer();
        transfer.items.add(new File([data.buffer], 'extensible.wav', { type: 'audio/wav' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
      });
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText('Ready · 1.0 s', { timeout: 15000 });
      await frame.locator('input').evaluate(async (input: HTMLInputElement) => {
        const file = input.files?.item(0);
        if (!file) throw new Error('Missing sample');
        const bytes = await file.arrayBuffer();
        new DataView(bytes).setUint32(40, 1, true);
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], 'front-left.wav', { type: 'audio/wav' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
      });
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText(
        'front-center mono or standard left/right stereo',
      );
      await frame.locator('input').evaluate(async (input: HTMLInputElement) => {
        const file = input.files?.item(0);
        if (!file) throw new Error('Missing front-left sample');
        const bytes = new DataView(await file.arrayBuffer());
        bytes.setUint32(24, 22050, true);
        bytes.setUint32(28, 44100, true);
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes.buffer], 'low-rate.wav', { type: 'audio/wav' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
      });
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText(
        'Unsupported speaker layout and sample rate.',
      );
      await expect(frame.locator('output')).toContainText('44.1 or 48 kHz');
      for (const mask of [0x3f, 0, 0x1]) {
        await frame.locator('input').evaluate(async (input: HTMLInputElement, layout) => {
          const file = input.files?.item(0);
          if (!file) throw new Error('Missing sample');
          const rate = layout === 0 ? 32000 : 44100;
          const frames = layout === 0 ? rate / 4 : rate;
          const bytes = new DataView(new ArrayBuffer(68 + frames * 12));
          new Uint8Array(bytes.buffer).set(new Uint8Array(await file.slice(0, 68).arrayBuffer()));
          bytes.setUint32(4, bytes.byteLength - 8, true);
          bytes.setUint16(22, 6, true);
          bytes.setUint32(24, rate, true);
          bytes.setUint32(28, rate * 12, true);
          bytes.setUint16(32, 12, true);
          bytes.setUint32(40, layout, true);
          bytes.setUint32(64, bytes.byteLength - 68, true);
          const transfer = new DataTransfer();
          transfer.items.add(new File([bytes.buffer], 'surround.wav', { type: 'audio/wav' }));
          input.files = transfer.files;
          input.dispatchEvent(new Event('change'));
        }, mask);
        await frame.getByRole('button', { name: 'Master audio' }).click();
        await expect(frame.locator('output')).toContainText(
          mask === 0
            ? 'Unsupported speaker layout and sample rate.'
            : mask === 0x3f
              ? 'Unsupported speaker layout.'
              : 'Unable to master',
        );
        await expect(frame.locator('output')).toContainText('0.5–30 second');
      }
      await frame.locator('input').evaluate((input: HTMLInputElement) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File(['{}'], 'invalid.json', { type: 'application/json' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
      });
      await frame.getByRole('button', { name: 'Master audio' }).click();
      await expect(frame.locator('output')).toContainText('Unable to master');
    } else {
      await expect(frame.locator('output')).toContainText('of 40 results');
      await frame.locator('input').fill('noSuchToken');
      await expect(frame.locator('output')).toHaveText('No matching notes');
    }
    await page.locator('.lab summary').click();
    await expect(page.locator('.lab iframe')).toHaveCount(0);
    expect(sent).toEqual([]);
  });
}
test('recover an interrupted synthetic job and reuse the verified processor', async ({ page }) => {
  const url = 'http://127.0.0.1:8968/audio-forge/';
  await page.setViewportSize({ width: 390, height: 830 });
  let loads = 0;
  let resume!: () => void;
  const paused = new Promise<void>((resolve) => {
    resume = resolve;
  });
  let discard!: () => void;
  const discarded = new Promise<void>((resolve) => {
    discard = resolve;
  });
  await page.route('**/forge_browser.wasm', async (route) => {
    if (++loads === 1) {
      resume();
      await discarded;
      return route.abort();
    } else if (loads === 2) {
      await route.abort();
    } else await route.continue();
  });
  await page.goto(url);
  await page.locator('select').selectOption('-20');
  await page.locator('button').click();
  await paused;
  // Simulate tab duplication: sessionStorage is copied but OPFS remains shared.
  const pointer = await page.evaluate(() => sessionStorage.getItem('forge-test-tone'));
  if (!pointer) throw new Error('Missing test tone checkpoint');
  const copy = await page.context().newPage();
  await copy.addInitScript((name) => {
    sessionStorage.setItem('forge-test-tone', name);
  }, pointer);
  await copy.goto(url);
  await expect(copy.locator('output')).toContainText('Target restored');
  // Exercise the new job without warming the original tab's WASM cache.
  await copy.route('**/forge_browser.wasm', (route) => route.abort());
  await copy.locator('select').selectOption('-14');
  await copy.locator('button').click();
  await expect(copy.locator('output')).toContainText('Unable', { timeout: 15000 });
  await copy.close();
  await page.reload();
  discard();
  await expect(page.locator('output')).toContainText('Target restored');
  await expect(page.locator('select')).toHaveValue('-20');
  await page.locator('button').click();
  await expect(page.locator('output')).toContainText('Unable');
  await page.locator('button').click();
  await expect(page.locator('output')).toContainText('Ready', { timeout: 15000 });
  await page.reload();
  await page.locator('button').click();
  await expect(page.locator('output')).toContainText('Ready', { timeout: 15000 });
  expect(loads).toBe(3);
});

test('a blocked retry pointer leaves no orphan file and the tone still runs', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(sessionStorage, 'setItem', {
      value: () => {
        document.documentElement.dataset.pointerBlocked = 'true';
        throw new DOMException('Storage full', 'QuotaExceededError');
      },
    });
  });
  await page.goto('http://127.0.0.1:8968/audio-forge/');
  await page.locator('button').click();
  await expect(page.locator('output')).toContainText('Ready', { timeout: 15000 });
  await expect(page.locator('html')).toHaveAttribute('data-pointer-blocked', 'true');
  const pending = await page.evaluate(async () => {
    const root = (await navigator.storage.getDirectory()) as FileSystemDirectoryHandle & {
      keys(): AsyncIterable<string>;
    };
    const names: string[] = [];
    for await (const name of root.keys()) {
      if (name.startsWith('tone-')) names.push(name);
    }
    return names;
  });
  expect(pending).toEqual([]);
});

test('mobile project visits preload their summit and defer install code until needed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await page.goto('/aetheris-rs/');
  await expect(page.locator('link[rel=preload][as=image]')).toHaveAttribute(
    'href',
    '/brand/summit-night-small.webp',
  );
  await page.evaluate(() => document.fonts.ready);
  expect(requests.filter((path) => path.startsWith('/fonts/inter-'))).toEqual([
    '/fonts/inter-core.woff2',
  ]);
  const install = page.locator('.install-set');
  await expect(install.locator('code').first()).toBeAttached();
  expect(requests.some((path) => path.includes('/InstallTabs.'))).toBe(false);
  await install.scrollIntoViewIfNeeded();
  await expect(install.locator('[data-copy]').first()).toBeVisible();
});

test('homepage prioritizes only the selected mobile poster', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const posters: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/brand/obsidian-')) posters.push(new URL(request.url()).pathname);
  });
  const hint = page.locator('link[rel=preload][as=image]');
  await page.goto('/');
  await expect(hint).toHaveAttribute('href', '/brand/obsidian-night-small.webp');
  expect(posters).toEqual(['/brand/obsidian-night-small.webp']);
  await page.evaluate(() => {
    localStorage.setItem('the40thieves.theme', 'light');
  });
  posters.length = 0;
  await page.reload();
  await expect(hint).toHaveAttribute('href', '/brand/obsidian-day-small.webp');
  expect(posters).toEqual(['/brand/obsidian-day-small.webp']);
  await page.goto('/projects/');
  await expect(hint).toHaveAttribute('href', '/brand/summit-day-small.webp');
  await page.goto('/#main-content');
  await expect(hint).toHaveAttribute('href', '/brand/obsidian-day-small.webp');
  await page.goto('/projects/');
  // Start at the old homepage URL to exercise followProjectBookmark's redirect.
  await page.goto('/#project-codecalc');
  await expect(page).toHaveURL(/\/projects\/#project-codecalc$/);
  await expect(hint).toHaveCount(0);
});

for (const [route, breakpoint, width, art] of [
  ['/alexandria/try/', 760, 480, 'summit-edge'],
  ['/alexandria/try/', 760, 481, 'summit'],
  ['/alexandria/try/', 760, 760, 'summit'],
  ['/reliquary-tc/', 800, 390, 'summit-vault'],
  ['/reliquary-tc/', 800, 480, 'summit-vault'],
  ['/reliquary-tc/', 800, 481, 'summit'],
  ['/reliquary-tc/', 800, 800, 'summit'],
] as const) {
  test(`${route} at ${String(width)}px prioritizes only the active summit`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', {
        value: { downlink: 5, effectiveType: '4g', rtt: 200 },
      });
    });
    const requests: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (/^\/brand\/(summit|vault)-.*\.webp$/.test(path)) requests.push(path);
    });
    const hint = page.locator('link[rel=preload][as=image]');
    async function checkArtwork(light: boolean) {
      const summit = `/brand/${art}-${light ? 'day' : 'night'}-small.webp`;
      const dial = light ? '/brand/vault-light-420.webp' : '/brand/vault-420.webp';
      const expected = route === '/reliquary-tc/' ? [summit, dial] : [summit];
      await expect(hint).toHaveCount(expected.length);
      await expect(page.locator('link[as=image][fetchpriority=high]')).toHaveAttribute(
        'href',
        summit,
      );
      const peaks = route === '/reliquary-tc/' ? '.stage .range' : '.page-intro .peaks';
      await expect(page.locator(peaks)).toHaveCSS(
        'background-image',
        new RegExp(summit.replace('.', '\\.')),
      );
      if (route === '/reliquary-tc/') {
        await expect(page.locator('link[as=image][fetchpriority=low]')).toHaveAttribute(
          'href',
          dial,
        );
      }
      await expect.poll(() => [...requests].sort()).toEqual(expected);
    }
    await page.goto(route);
    await checkArtwork(false);
    await page.evaluate(() => {
      localStorage.setItem('the40thieves.theme', 'light');
    });
    requests.length = 0;
    await page.reload();
    await checkArtwork(true);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.reload();
    await expect(hint).toHaveCount(0);
    if (width !== breakpoint) return;
    await page.emulateMedia({ forcedColors: 'none' });
    await page.setViewportSize({ width: breakpoint + 1, height: 900 });
    await page.reload();
    await expect(hint).toHaveCount(1);
    await expect(hint).toHaveAttribute('href', '/brand/summit-day.webp');
    await expect(
      page.locator(route === '/reliquary-tc/' ? '.stage .range' : '.page-intro .peaks'),
    ).toHaveCSS('background-image', /summit-day\.webp/);
  });
}

test('without network data the dial waits for the summit and honors reduced data', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: undefined });
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      query === '(prefers-reduced-data: reduce)'
        ? match(sessionStorage.getItem('reduceData') ? 'all' : 'not all')
        : match(query);
  });
  // Keep the parser behind the blocking styles to exercise a fast summit.
  const styles = Promise.withResolvers<undefined>();
  const summit = Promise.withResolvers<undefined>();
  await page.route('**/*.css', async (route) => {
    await styles.promise;
    await route.continue();
  });
  await page.route('**/summit-vault-night-small.webp', async (route) => {
    await summit.promise;
    await route.continue();
  });
  const dial = page.locator('link[rel=preload][href="/brand/vault-420.webp"]');
  try {
    await page.goto('/reliquary-tc/', { waitUntil: 'commit' });
    await expect(page.locator('link[as=image][fetchpriority=high]')).toHaveCount(1);
    await expect(dial).toHaveCount(0);
    summit.resolve(undefined);
    await expect(dial).toHaveAttribute('fetchpriority', 'low');
  } finally {
    summit.resolve(undefined);
    styles.resolve(undefined);
  }
  await page.waitForLoadState('load');
  await page.evaluate(() => {
    sessionStorage.setItem('reduceData', '1');
  });
  await page.reload();
  await expect(dial).toHaveCount(0);
  await expect(page.locator('.dial .metal')).toHaveCSS('background-image', /vault-420\.webp/);
});

test('Reliquary leaves the dial to CSS on constrained or unmeasured connections', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const network = sessionStorage.getItem('testNetwork');
    Object.defineProperty(navigator, 'connection', {
      value: network ? JSON.parse(network) : undefined,
    });
  });
  await page.goto('/projects/');
  const dials: string[] = [];
  await page.route('**/brand/vault-*.webp', async (route) => {
    dials.push(new URL(route.request().url()).pathname);
    await route.continue();
  });
  for (const network of [
    {},
    { effectiveType: '4g', rtt: 50 },
    { downlink: 10, effectiveType: '4g', rtt: 0, saveData: false },
    { downlink: 10, effectiveType: '4g' },
    { downlink: 10, rtt: 1500, saveData: false },
    { downlink: 10, effectiveType: '4g', rtt: 201 },
    { downlink: 1.6, effectiveType: '4g', rtt: 100 },
    { downlink: 4.9, effectiveType: '4g', rtt: 50 },
    { downlink: 10, effectiveType: '3g', rtt: 50 },
    { downlink: 10, effectiveType: '4g', rtt: 50, saveData: true },
  ]) {
    await page.evaluate((value) => {
      sessionStorage.setItem('testNetwork', JSON.stringify(value));
    }, network);
    dials.length = 0;
    await page.goto('/reliquary-tc/');
    const hint = page.locator('link[rel=preload][as=image]');
    await expect(hint).toHaveCount(1);
    await expect(hint).toHaveAttribute('href', '/brand/summit-vault-night-small.webp');
    await expect(page.locator('.dial .metal')).toHaveCSS('background-image', /vault-420\.webp/);
    await expect.poll(() => [...dials]).toEqual(['/brand/vault-420.webp']);
    await expect(page.locator('.unlock')).toBeEnabled();
  }
});

test('Reliquary prioritizes the summit only for hero visits without forced-colors support', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      // A measured connection can omit the optional effective type.
      value: { downlink: 10, rtt: 50, saveData: false },
    });
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => match(query.includes('forced-colors') ? 'not all' : query);
  });
  const hint = page.locator('link[rel=preload][as=image]');
  // Navigate from another page so the head script sees each incoming hash.
  for (const target of ['hero-title', '%68ero-title', 'old-bookmark', '%invalid']) {
    await page.goto('/projects/');
    await page.goto('/reliquary-tc/#' + target);
    await expect(hint).toHaveCount(2);
    await expect(hint.first()).toHaveAttribute('href', '/brand/summit-vault-night-small.webp');
    await expect(hint.last()).toHaveAttribute('href', '/brand/vault-420.webp');
  }
  const samples = await page
    .locator('#sample-vault option[data-key]')
    .evaluateAll((options) =>
      options.map((option) => 'sample-' + (option.getAttribute('data-key') ?? '')),
    );
  expect(samples.length).toBeGreaterThan(0);
  for (const target of [...samples, 'install', '%69nstall', 'search-dial']) {
    await page.goto('/projects/');
    await page.goto('/reliquary-tc/#' + target);
    await expect(hint).toHaveCount(0);
  }
});

test('compare matching scores only and keep static reports', async ({ page }) => {
  for (const slug of ['alexandria-mcp', 'reliquary-tc']) {
    await page.goto('/' + slug + '/benchmarks/');
    await page.locator('.lens summary').click();
    const panel = page.locator('.reading-panel:visible');
    await expect(panel).not.toContainText('percentage points');
    if (slug === 'alexandria-mcp') {
      await expect(panel).toContainText('No second measurement');
      await expect(panel).toContainText('different list lengths');
    } else {
      await expect(panel).not.toContainText('No second measurement');
      await expect(panel.locator('.comparison a')).toHaveText('Earlier run · 16:42 UTC');
      await expect(panel.locator('.comparison')).toContainText('Unchanged');
    }
    await page.locator('.lens input').last().check();
    await expect(panel).toContainText('No second measurement');
    if (slug === 'reliquary-tc') await expect(panel).toContainText('host calibration');
  }
});
test('interactive design examples and URL restoration', async ({ page }) => {
  await page.goto('/design/library/');
  const study = page.locator('details.study');
  await study.locator('summary').click();
  await study.locator('select').selectOption({ label: 'Video cut' });
  await study.locator('input').fill('75');
  await expect(study.locator('[role=status]')).toContainText('frame 9');
  const query = page.locator('#library-search input');
  await query.fill('unmatched-xyzz');
  await expect(page.locator('#library-search output')).toContainText('No matches');
  await page.goBack();
  await expect(query).toHaveValue('');
});
