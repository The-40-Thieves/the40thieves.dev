import { expect, test } from '@playwright/test';
import { fromSandbox, fromHub } from '../../../workers/sandbox/public/contract/v1.js';
import schema from '../../../workers/sandbox/public/contract/v1.schema.json' with { type: 'json' };

const hub = 'https://the40thieves.dev';
const sandbox = 'https://sandbox.the40thieves.dev';
// The synthetic production origins below must never install a real service worker.
test.use({ serviceWorkers: 'block' });

test('the two message directions match the published contract', () => {
  expect(schema.oneOf.map((branch) => branch.enum)).toEqual([fromSandbox, fromHub]);
});

for (const [width, theme] of [
  [390, 'light'],
  [1360, 'dark'],
] as const) {
  test(`CodeCalc isolated register at ${String(width)} px`, async ({ page, baseURL }) => {
    // Keep the real origins, headers and CSP. Fulfil both hosts from local Workers.
    const rejected: string[] = [];
    const errors: string[] = [];
    const other: string[] = [];
    page.on('console', (msg) => {
      if (msg.text() === 'Ignored an unexpected playground message.') rejected.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.name));
    await page.setViewportSize({ width, height: 870 });
    await page.addInitScript((t) => {
      if (location.origin === 'https://the40thieves.dev')
        localStorage.setItem('the40thieves.theme', t);
    }, theme);
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      const local =
        url.origin === sandbox ? 'http://127.0.0.1:8968' : url.origin === hub ? baseURL : null;
      if (!local) {
        other.push(url.hostname);
        return route.abort();
      }
      const response = await route.fetch({
        url: local + url.pathname + url.search,
        maxRedirects: 0,
      });
      return route.fulfill({ response });
    });
    await page.goto(hub + '/codecalc/try/');
    const frame = page.frameLocator('iframe');
    const doc = frame.locator('html');
    await frame.getByRole('button', { name: '16-bit', exact: true }).click();
    await expect(frame.locator('#lab')).toBeHidden();
    const decimal = frame.getByLabel('Decimal', { exact: true });
    await expect(decimal).toBeVisible();
    await expect(doc).toHaveAttribute('data-theme', theme);
    await frame.getByRole('button', { name: 'Bit 15, value 32768' }).click();
    await expect(decimal).toHaveValue('32808');
    await expect(frame.locator('#signed')).toHaveText('-32728');
    await expect(frame.locator('#hex')).toHaveText('0x8028');
    await decimal.clear();
    await expect(frame.getByRole('alert')).toBeVisible();
    await expect(frame.locator('#signed')).toHaveText('—');
    await expect(frame.locator('#hex')).toHaveText('—');
    await expect(frame.getByRole('button', { name: 'Bit 15, value 32768' })).toBeDisabled();
    await decimal.fill('65536');
    await expect(frame.getByRole('alert')).toBeVisible();
    await expect(frame.getByText('Invert bits')).toBeDisabled();
    expect(
      await doc.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
      ),
    ).toBe(true);
    await frame.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(decimal).toHaveValue('40');
    await frame.getByText('Invert bits').click();
    await expect(frame.locator('#signed')).toHaveText('-41');
    await expect(frame.locator('#hex')).toHaveText('0xFFD7');
    await page.locator('#theme-toggle').click();
    await expect(doc).toHaveAttribute('data-theme', theme === 'dark' ? 'light' : 'dark');
    await expect(decimal).toHaveValue('65495');
    // A correct payload with the wrong sender, an unknown origin and a free-form
    // payload from the expected sender must all be dropped without logging data.
    await page.evaluate(
      ({ sandbox, hub }) => {
        const peer = document.querySelector('iframe')?.contentWindow;
        window.dispatchEvent(
          new MessageEvent('message', { origin: sandbox, source: window, data: 'v1:ready' }),
        );
        window.dispatchEvent(
          new MessageEvent('message', { origin: hub, source: peer, data: 'v1:ready' }),
        );
        peer?.postMessage({ type: 'v1:light', key: 'discard' }, sandbox);
      },
      { hub, sandbox },
    );
    await doc.evaluate(
      (_, theme) =>
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: 'https://unrelated.invalid',
            source: parent,
            data: 'v1:' + theme,
          }),
        ),
      theme,
    );
    await expect.poll(() => rejected.length).toBe(4);
    await expect(doc).toHaveAttribute('data-theme', theme === 'dark' ? 'light' : 'dark');
    // The theme change can leave a landscape image in flight. Leave the
    // synthetic origins before removing interception, then drain local fetches.
    await page.goto('about:blank');
    await page.unrouteAll({ behavior: 'wait' });
    expect([...errors, ...other]).toEqual([]);
  });
}
