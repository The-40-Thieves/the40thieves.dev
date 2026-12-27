import { expect, test } from '@playwright/test';

test.skip(
  !process.env.HUB_SANITY_FIXTURE,
  'These editorial examples are only in the offline dataset.',
);

test('Reliquary keeps the display face and extended characters on demand', async ({ page }) => {
  const fonts: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.woff2')) fonts.push(path);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/reliquary-tc/');
  await expect(page.locator('link[as=font][fetchpriority=low]')).toHaveAttribute(
    'href',
    '/fonts/inter-core.woff2',
  );
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(fonts).toEqual(['/fonts/inter-core.woff2']);

  // FontFaceSet.load can fetch every face whose unicode-range overlaps the
  // sample. Render real text so the browser chooses the face used for layout.
  await page.evaluate(() => {
    const sample = document.createElement('span');
    sample.style.font = 'oblique 7deg 480 40px "Thieves Incised"';
    sample.textContent = 'Vault';
    document.body.insertBefore(sample, document.body.firstChild);
  });
  await expect.poll(() => fonts.slice(1)).toEqual(['/fonts/ThievesIncised-core.woff2']);

  await page.evaluate(async () => {
    await document.fonts.load('oblique 7deg 480 40px "Thieves Incised"', 'Å');
    await document.fonts.load('400 16px Inter', 'ñ');
  });
  expect(fonts.slice(2).sort()).toEqual([
    '/fonts/ThievesIncised-Variable.woff2',
    '/fonts/inter-latin.woff2',
  ]);
});

test('published team and article entries appear on the homepage and in the changelog', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Example contributor' })).toBeVisible();
  await page.getByRole('link', { name: 'Org README rendered from the manifest' }).click();
  await expect(page).toHaveURL(/changelog\/#org-readme-from-manifest$/);
  await expect(page.locator('#org-readme-from-manifest')).toContainText('Article');
  await page.goto('/agent-graph/');
  await expect(page.locator('#showcase')).toHaveCount(0);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the gallery still offers a video poster and native playback', async ({ page }) => {
    await page.route('https://res.cloudinary.com/dlju18kt4/{image,video}/upload/**', (route) =>
      route.fulfill({ path: 'public/brand/icon-180.png' }),
    );
    await page.goto('/reliquary-tc/');
    const video = page.locator('video:visible');
    await expect(video).toHaveCount(1);
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute('poster', /sample-walkthrough\.jpg$/);
    await expect(video).toHaveAttribute('controls');
    await expect(video).toHaveAttribute('preload', 'none');
  });
});

test('the native poster loads immediately without an intersection observer', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'IntersectionObserver');
  });
  await page.route('https://res.cloudinary.com/dlju18kt4/{image,video}/upload/**', (route) =>
    route.fulfill({ path: 'public/brand/icon-180.png' }),
  );
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/reliquary-tc/');
  const video = page.getByLabel('Selecting a topic reveals its linked notes.');
  await expect(video).toHaveAttribute('poster', /sample-walkthrough\.jpg$/);
});

test('project gallery uses a responsive Cloudinary source and click-to-play video alongside the native demo', async ({
  page,
}) => {
  await page.route('https://res.cloudinary.com/dlju18kt4/{image,video}/upload/**', (route) =>
    route.fulfill({ path: 'public/brand/icon-180.png' }),
  );
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/reliquary-tc/');
  const video = page.getByLabel('Selecting a topic reveals its linked notes.');
  await expect(video).toHaveAttribute('data-poster', /sample-walkthrough\.jpg$/);
  await expect(video).not.toHaveAttribute('poster');
  await page.getByRole('link', { name: 'How it works', exact: true }).click();
  await expect(
    page.getByText('Follow the connections between notes in a sample vault.'),
  ).toBeVisible();
  const image = page.getByRole('img', { name: 'The sample vault graph' });
  await expect(image).toHaveAttribute(
    'srcset',
    /v1721358800\/the40thieves\/sample-vault 320w.*1366w/,
  );
  await expect
    .poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await expect(video).toHaveAttribute('preload', 'none');
  await expect(video.locator('source').first()).toHaveAttribute('src', /w_640\/v1721358900\//);
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveAttribute('poster', /sample-walkthrough\.jpg$/);
  await expect(video).not.toHaveAttribute('autoplay');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /sample-vault$/,
  );
  await expect(page.getByRole('button', { name: 'Explore graph' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const twin = await page.request.get('/reliquary-tc.md');
  expect(await twin.text()).toContain('Explore connections between notes.');
});
