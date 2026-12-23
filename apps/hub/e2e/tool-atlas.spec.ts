import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('a tool search adds its server and exports the selected client format', async ({ page }) => {
  await page.goto('/tools/');
  const search = page.getByRole('searchbox', { name: 'Search servers and tools' });
  await expect(page.getByText('Your stack is empty')).toBeVisible();
  await search.fill('file history');
  await expect(page.locator('.ta-tools')).toContainText('file_history');
  await page.locator('.ta-info').first().click();
  await expect(page.locator('.ta-extra')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Agent Graph to stack' }).click();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByLabel('Category').selectOption('Research');
  await expect(page.getByRole('button', { name: 'Add Agent Graph to stack' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Alexandria MCP to stack' }).click();
  await page.getByRole('combobox', { name: 'Client', exact: true }).selectOption('vscode');
  await page.reload();
  await expect(page.locator('.ta-picked li')).toHaveCount(2);
  await expect(page.getByRole('combobox', { name: 'Client', exact: true })).toHaveValue('vscode');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download config' }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe('mcp.json');
  expect(JSON.parse(await readFile(await download.path(), 'utf8'))).toMatchObject({
    servers: { 'agent-graph': { type: 'stdio' }, alexandria: { command: 'npx' } },
  });
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('Your stack is empty')).toBeVisible();
});

test('anonymous links restore only the selected client and IDs on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = 'b80b20f8-2ff2-4448-bde9-ded892dea163';
  const stack = { client: 'cursor', servers: ['alexandria-mcp', 'codecalc'] };
  await page.route('**/stacks.json*', async (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual(stack);
      await route.fulfill({ json: { id } });
    } else {
      expect(new URL(request.url()).searchParams.get('id')).toBe(id);
      await route.fulfill({ json: stack });
    }
  });
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Try a research stack' }).click();
  await page.locator('.ta-jump').click();
  await page.getByRole('combobox', { name: 'Client', exact: true }).selectOption('cursor');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const link = await page.getByLabel('Stack link').inputValue();
  expect(link).toBe(page.url() + '#stack=' + id);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.goto(link);
  await expect(page.locator('.ta-status')).toContainText('Shared stack loaded');
  await expect(page.locator('.ta-picked li')).toHaveCount(2);
  await expect(page.locator('.ta-builder-title')).toBeInViewport();
  await page.getByRole('button', { name: 'Remove CodeCalc', exact: true }).click();
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('.ta-picked li')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('failed sharing leaves the local stack usable', async ({ page }) => {
  await page.route('**/stacks.json*', async (route) => {
    await route.fulfill({ status: 503 });
  });
  await page.goto('/tools/');
  await page.getByRole('button', { name: 'Try a research stack' }).click();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.locator('.ta-status')).toContainText('Sharing is unavailable');
  await expect(page.getByRole('button', { name: 'Download config' })).toBeEnabled();
});
