import { expect, test } from '@playwright/test';
test('finder picks projects, guides and examples on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/projects/');
  const find = page.locator('#finder');
  await find.locator('summary').click();
  await find.locator('select').selectOption('reliquary-tc');
  await expect(find.locator('a:visible')).toHaveAttribute('href', '/reliquary-tc/');
  await find.getByRole('button', { name: 'Guide' }).click();
  await expect(find.locator('a:visible')).toHaveAttribute('href', /^https:/);
  await find.getByRole('button', { name: 'Try it' }).click();
  await expect(find.locator('a:visible')).toHaveAttribute('href', '/reliquary-tc/try/');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
test('release enrollment stays closed outside the production origin', async ({ request }) => {
  const result = await request.get('/subscription?project=audio-forge');
  expect(result.status()).toBe(503);
  expect(result.headers()['cache-control']).toContain('no-store');
  expect(result.headers()['referrer-policy']).toBe('strict-origin');
  expect(result.headers()['content-security-policy']).toContain("form-action 'self'");
  expect(await result.text()).not.toContain('<form');
});
test('task order requires both reviews and tests', async ({ page }) => {
  await page.goto('/deepmind-math-ds/');
  const tasks = page.locator('.tasks');
  for (const label of ['Draft', 'Review', 'Test', 'Publish'])
    await tasks.getByRole('button', { name: label, exact: true }).click();
  await expect(tasks.getByRole('status')).toContainText('Valid order');
});
test('sample vault searches offline', async ({ page, context }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).hostname !== '127.0.0.1' || r.method() !== 'GET') outside.push(r.url());
  });
  await page.goto('http://127.0.0.1:8968/local/reliquary-tc/');
  await expect(page.locator('li')).toHaveCount(1);
  await context.setOffline(true);
  await page.getByText('Signal 183', { exact: true }).click();
  await expect(page.locator('li')).toContainText('signal183');
  await page.locator('input').fill('unmatched');
  await page.locator('input').press('Enter');
  await expect(page.getByRole('status')).toContainText('No matches');
  expect(outside).toEqual([]);
});
test('30 seconds through the WASM limiter, no uploads', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || new URL(r.url()).hostname !== '127.0.0.1') posts.push(r.url());
  });
  await page.goto('http://127.0.0.1:8968/local/audio-forge/');
  await page.getByText('Master locally').click();
  await expect(page.getByRole('status')).toContainText('30.00 s mastered · CPU', {
    timeout: 16000,
  });
  console.log(await page.getByRole('status').textContent());
  await page.getByText('Reset', { exact: true }).click();
  await expect(page.locator('#play')).toBeHidden();
  expect(posts).toEqual([]);
});
test('stereo file stays local through the matrix and audio worklet', async ({ page }) => {
  const offsite: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || new URL(r.url()).hostname !== '127.0.0.1') offsite.push(r.url());
  });
  await page.goto('http://127.0.0.1:8968/local/audio-forge/');
  await page.locator('input').evaluate((input: HTMLInputElement) => {
    const pcm = new Uint8Array(44 + 48000 * 4);
    const data = new DataView(pcm.buffer);
    const text = new TextEncoder();
    pcm.set(text.encode('RIFF'), 0);
    data.setUint32(4, pcm.length - 8, true);
    pcm.set(text.encode('WAVEfmt '), 8);
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 2, true);
    data.setUint32(24, 48000, true);
    data.setUint32(28, 192000, true);
    data.setUint16(32, 4, true);
    data.setUint16(34, 16, true);
    pcm.set(text.encode('data'), 36);
    data.setUint32(40, pcm.length - 44, true);
    for (let i = 0; i < 48000; i++) {
      data.setInt16(44 + i * 4, Math.round(4900 * Math.sin(i * 0.04)), true);
      data.setInt16(46 + i * 4, Math.round(6000 * Math.cos(i * 0.03)), true);
    }
    const transfer = new DataTransfer();
    transfer.items.add(new File([pcm], 'stereo.wav', { type: 'audio/wav' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('#stem').selectOption('side');
  await page.getByText('Master locally').click();
  const status = page.getByRole('status');
  await expect(status).toContainText('1.00 s mastered', { timeout: 15000 });
  console.log(await status.textContent());
  // AudioWorklet requests are not exposed as ordinary page responses in Chromium.
  const play = page.locator('#play');
  await play.click();
  await expect(play).toHaveText('Stop playback');
  await expect(play).toHaveText('Play at reduced volume');
  await expect(status).toContainText('mastered');
  expect(offsite).toEqual([]);
});
