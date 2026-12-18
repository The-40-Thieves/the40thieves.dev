import { expect, test } from '@playwright/test';

const source = 'https://docs.the40thieves.dev/agent-graph/file-history';
const sentence =
  'A fidelity of inferred means the path involved an assumption, such as the working directory.';
const question = 'What does inferred mean in Agent Graph?';
const files = '/guide-passages/agent-graph.json';
test.beforeEach(async ({ page }) => {
  await page.route('**' + files, (route) =>
    route.fulfill({
      json: [
        {
          id: 'agent-graph/file-history',
          href: source,
          title: 'Trace a file',
          revision: 'a'.repeat(64),
          passages: [{ heading: 'Confidence', text: sentence }],
        },
      ],
    }),
  );
});
test('site search fetches only the named project on demand and links to the source', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/guide-passages/'))
      requests.push(req.url().slice(req.url().indexOf('/guide-passages/')));
  });
  await page.goto('/');
  await page.locator('#search-toggle').click();
  const input = page.locator('[cmdk-input]');
  await expect(input).toBeVisible();
  expect(requests).toEqual([]);
  await input.fill(question);
  const hit = page.locator('[cmdk-item]').filter({ hasText: 'Trace a file · Confidence' });
  await expect(hit).toHaveAttribute('data-value', source);
  expect(requests).toEqual([files]);
});
for (const available of [false, true]) {
  test(
    'mobile guide cites text and refuses unsupported commands, Nano available ' + String(available),
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript((enabled) => {
        Object.defineProperty(window, 'LanguageModel', {
          configurable: true,
          value: enabled
            ? {
                availability: () => Promise.resolve('available'),
                create: () =>
                  Promise.resolve({
                    prompt: () => Promise.resolve('{"index":0,"command":"made-up-command"}'),
                    destroy() {
                      document.documentElement.dataset.released = 'yes';
                    },
                  }),
              }
            : undefined,
        });
      }, available);
      await page.goto('/projects/#guide');
      const dialog = page.getByRole('dialog', { name: 'Project guide' });
      const input = dialog.getByLabel(available ? 'Ask on this device' : 'Search published guides');
      await input.fill(question);
      await input.press('Enter');
      await expect(dialog.getByRole('link', { name: /Trace a file · Confidence/ })).toHaveAttribute(
        'href',
        source,
      );
      await expect(dialog).toContainText(sentence);
      if (available) await expect(page.locator('html')).toHaveAttribute('data-released', 'yes');
      await expect(dialog.locator('mark,code')).toHaveCount(0);
      await expect(dialog).not.toContainText('made-up-command');
      await input.fill('Agent Graph unverifiedxyz');
      await input.press('Enter');
      await expect(dialog).toContainText('couldn’t verify');
      await expect(dialog.locator('article,code')).toHaveCount(0);
      await expect(dialog.getByRole('link', { name: /agent.graph/i })).toHaveAttribute(
        'href',
        '/agent-graph/',
      );
    },
  );
}
