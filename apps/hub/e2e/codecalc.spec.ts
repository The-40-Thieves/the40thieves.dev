import { expect, test } from '@playwright/test';

const app = 'http://127.0.0.1:8968/codecalc/';

test('saved scripts stay local and shared code needs an explicit run', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(String.prototype, 'toWellFormed', { value: undefined }),
  );
  await page.goto(app);
  await page.locator('[data-mode="r"]').click();
  const source = page.locator('#source');
  const code = '# Δ / 40% & #\nmean(c(40,44))';
  await source.fill(code);
  await page.locator('#save').click();
  await page.locator('#share').click();
  const link = await page.locator('#link').inputValue();
  expect(link).toBe(app + '#v1/r/' + encodeURIComponent(code));
  await page.goto('about:blank');
  await page.goto(link);
  await expect(source).toHaveValue(code);
  await expect(page.locator('#notice')).toContainText('Review before running');
  await expect(page.locator('#status')).toHaveText('Ready');
  await expect(page.locator('#result')).toBeEmpty();
  await page.locator('#example').click();
  await page.locator('#restore').click();
  await expect(source).toHaveValue(code);
  await page.locator('summary').click();
  await page.locator('#forget').click();
  await expect(page.locator('#restore')).toBeHidden();
  await page.goto(app + '#v1/r/%FF');
  await expect(page.locator('#notice')).toContainText('Invalid session');
  await expect(source).toHaveValue(code);
});

test('a modified shell file is replaced before offline use', async ({ page }) => {
  await page.goto(app);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const cacheName = await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.startsWith('codecalc-shell-'));
    if (!name) throw new Error('Missing installed shell');
    const cache = await caches.open(name);
    await cache.put('./lab.js', new Response('damaged'));
    return name;
  });
  await page.reload();
  await expect(page.locator('#engine')).toContainText('Pyodide');
  expect(
    await page.evaluate(async (name) => {
      const response = await (await caches.open(name)).match('./lab.js');
      return response?.url;
    }, cacheName),
  ).toBe(app + 'lab.js');
});

test('real runtimes survive an offline reload and can be cleared', async ({ page, context }) => {
  test.setTimeout(210_000);
  const policies = new Map<string, string>();
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname;
    policies.set(path, response.headers()['content-security-policy'] ?? '');
  });
  await page.goto(app);
  const run = page.locator('#run');
  const source = page.locator('#source');
  const output = page.locator('#result');
  const storage = page.locator('#storage');
  async function calculate(language: string, result: string, code?: string) {
    await page.locator('[data-mode="' + language + '"]').click();
    if (code) await source.fill(code);
    await run.click();
    await expect(run).toBeVisible({ timeout: 125_000 });
    await expect(output).toHaveText(result);
    await expect(storage).toContainText('saved for offline use');
  }
  const archives = () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      try {
        const dir = await root.getDirectoryHandle('codecalc-runtimes');
        const files = [];
        for await (const name of dir.keys()) files.push(name);
        return files.sort();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'NotFoundError') return [];
        throw err;
      }
    });
  expect(await archives()).toEqual([]);
  await calculate('python', '22140');
  await calculate('python', '42', '21*2');
  await source.fill('import asyncio\nawait asyncio.sleep(30)');
  await run.click();
  await page.locator('#stop').click();
  await expect(output).toContainText('Execution stopped');
  await calculate('wasm', '40');
  await calculate('r', '[1] 42', 'mean(c(40,44))');
  expect(await archives()).toEqual(['pyodide-314.0.8.tgz', 'wabt-1.0.39.tgz', 'webr-0.6.1.tgz']);
  const rWorker = '/codecalc/runtime/r/webr-worker.js';
  expect(
    [...policies].filter(([, value]) => value.includes("'unsafe-eval'")).map(([path]) => path),
  ).toEqual([rWorker]);
  expect(policies.get(rWorker)).toContain('connect-src ' + app + 'runtime/r/;');
  expect(policies.get('/codecalc/runner.js')).toContain("'wasm-unsafe-eval'");
  await context.setOffline(true);
  await page.reload();
  await calculate('python', '22140');
  await calculate('r', '[1] 42', 'mean(c(40,44))');
  await calculate('wasm', '40');
  await page.locator('summary').click();
  await page.locator('#clear').click();
  await expect(storage).toHaveText('Offline runtimes removed.');
  expect(await archives()).toEqual([]);
  await run.click();
  await expect(output).toContainText('Connect to download');
});
