import { expect, test } from '@playwright/test';

test('map points match catalog order and open an inspectable revision even after filtering', async ({
  page,
}) => {
  await page.goto('/');
  const points = page.locator('.pin');
  const slugs = await page
    .locator('[data-project]')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-project') ?? ''));
  expect(await points.evaluateAll((links) => links.map((a) => a.getAttribute('href')))).toEqual(
    slugs.map((slug) => '#note-' + slug),
  );
  const coordinates = await points.evaluateAll((links) =>
    links.map((a) => a.getBoundingClientRect().x),
  );
  expect(new Set(coordinates).size).toBe(slugs.length);
  await page.locator('#repo-filter').fill('unmatched-project');
  await expect(page.locator('#no-results')).toBeVisible();
  const point = page.locator('.pin[href="#note-agent-graph"]');
  await point.press('Enter');
  const note = page.locator('#note-agent-graph');
  await expect(note.locator('summary')).toBeFocused();
  await expect(note.locator('a[href*="/commit/"]')).toHaveAttribute(
    'href',
    /\/agent-graph\/commit\/[a-f0-9]{40}$/,
  );
  await note.getByRole('button', { name: /02 \/ Edit/ }).click();
  await expect(note.locator('pre')).toContainText('+ pnpm install');
  await note.getByRole('slider').press('ArrowRight');
  await expect(note.locator('output')).toContainText('Session C');
});
test('the small-screen atlas opens a field note in one tap and leaves the project link usable', async ({
  browser,
}) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 375, height: 812 } });
  await page.goto('/');
  await page.locator('.map-toggle').tap();
  await page.locator('.mobile summary.key').tap();
  await page.locator('.mobile a[href="#note-aetheris-rs"]').tap();
  await expect(page.locator('#note-aetheris-rs .links')).toBeVisible();
  await expect(page.locator('.mobile nav[aria-label="Commit Atlas"]')).toBeHidden();
  await page.goBack();
  const source = page.locator('.mobile a[href="#note-aetheris-rs"]');
  await expect(source).toBeFocused();
  await expect(source).toBeInViewport();
  await page.goForward();
  await expect(page.locator('#note-aetheris-rs summary')).toBeFocused();
  await page.locator('#project-aetheris-rs > a').tap();
  await expect(page).toHaveURL(/\/aetheris-rs\/$/);
  await page.close();
});
test('field notes and their example remain readable without scripts', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto('/');
  await page.locator('#note-agent-graph summary').click();
  await expect(page.locator('#note-agent-graph pre')).toContainText('+ pnpm install');
  await expect(page.locator('#repo-filter')).toBeHidden();
  await page.close();
});

test('empty directory filters wrap clear of the keyboard focus ring at large text sizes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of ['/', '/projects/']) {
    await page.goto(path);
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = '200%';
      await document.fonts.ready;
    });
    const filter = page.locator('#repo-filter');
    await filter.fill('no-such-name-here');
    const clear = page.locator('#no-results button');
    await clear.focus();
    const gap = await clear.evaluate((button) => {
      const message = document.createRange();
      if (!button.parentElement) throw new Error('Missing filter message');
      message.setStart(button.parentElement, 0);
      message.setEndBefore(button);
      const text = message.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      return Math.max(box.top - text.bottom, box.left - text.right) - ring;
    });
    expect(gap).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    await expect(filter).toBeFocused();
    await expect(page.locator('#no-results')).toBeHidden();
  }
});

test('task aliases, visible counts and the compass agree on Agent Graph', async ({ page }) => {
  await page.goto('/');
  const filter = page.locator('#repo-filter');
  const total = await page.locator('.pin').count();
  await filter.fill('file history');
  await expect(page.locator('.project-count')).toHaveText('(1 of ' + String(total) + ')');
  await expect(page.locator('[data-project]:visible')).toHaveAttribute(
    'data-project',
    'agent-graph',
  );
  const pin = page.locator('.pin[href="#note-agent-graph"]');
  await pin.focus();
  await expect(page.locator('.atlas-choice')).toHaveValue('agent-graph');
  await expect(page.locator('.task')).toContainText('Trace a file');
  await expect(page.locator('.engraving span')).toHaveText(
    (await pin.getAttribute('data-revision')) ?? 'missing',
  );
  await expect(page.locator('.engraving use').first()).toHaveAttribute(
    'href',
    '#ridge-agent-graph',
  );
  await expect(page.locator('.open-project')).toHaveAttribute('href', /\/agent-graph\/$/);
  await pin.press('Enter');
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  await expect(filter).toHaveValue('file history');
  await page.goBack();
  await expect(pin).toBeFocused();
  await expect(pin).toBeInViewport();
  await filter.fill('no-such-name-here');
  await expect(page.locator('.project-count')).toHaveText('(0 of ' + String(total) + ')');
  await pin.press('Enter');
  await expect(filter).toHaveValue('');
  await page.goBack();
  await expect(filter).toHaveValue('no-such-name-here');
  await expect(pin).toBeFocused();
});

test('atlas panels yield to the keyboard and secondary links have 44px targets', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('.map-toggle').press('Enter');
  for (const width of [1440, 851, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const help = page.locator('.explain summary');
    await help.press('Enter');
    await expect(page.locator('.explain p')).toBeVisible();
    await help.press('Tab');
    await expect(page.locator('.explain p')).toBeHidden();
    await expect(page.locator('#repo-filter')).toBeFocused();
    if (width < 850) {
      await page.locator('.mobile summary').press('Enter');
      await page.locator('.mobile nav a').last().press('Tab');
      await expect(page.locator('.mobile nav')).toBeHidden();
    }
    for (const link of await page.locator('.browse a,.release-links a,.library-card a').all()) {
      expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.locator('.skip-points').press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.locator('#repo-filter')).toBeFocused();
});

test('the compass works without WebGL and respects pause and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto('/');
  await expect(page.locator('.atlas-choice')).toBeHidden();
  await expect(page.locator('.mist')).toBeHidden();
  await expect(page.locator('.motes')).toBeHidden();
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some((entry) => /obsidian\.bin|obsidian[-.].*js/.test(entry.name)),
    ),
  ).toBe(false);
  await page.locator('.map-toggle').click();
  await expect(page.locator('.atlas-choice')).toBeVisible();
  await page
    .locator('.optic')
    .evaluate((canvas) => Object.defineProperty(canvas, 'getContext', { value: () => null }));
  await page.locator('.live').click();
  await expect(page.locator('.live')).toHaveText('2D');
  await expect(page.locator('.bezel')).toBeVisible();
  await expect(page.locator('.optic')).toBeHidden();
  await page.locator('.atlas-choice').selectOption('agent-graph');
  await page.getByRole('button', { name: 'Next project', exact: true }).click();
  await expect(page.locator('.task')).toContainText('citation');
  await page.getByRole('button', { name: 'Previous project', exact: true }).click();
  await expect(page.locator('.atlas-choice')).toHaveValue('agent-graph');
  await expect(page.locator('.open-project')).toHaveAccessibleName('Open project');
  await page.locator('.pause').click();
  await expect(page.locator('.pause')).toHaveAccessibleName('Resume landscape motion');
  await expect(page.locator('.play-mark svg')).toBeVisible();
  await expect(page.locator('.pause-mark svg')).toBeHidden();
  await expect(page.locator('.mist')).toHaveCSS('animation-play-state', 'paused');
  await page.locator('.pause').click();
  await expect(page.locator('.pause')).toHaveAccessibleName('Pause landscape motion');
  await expect(page.locator('.pause-mark svg')).toBeVisible();
  await expect(page.locator('.play-mark svg')).toBeHidden();
  await expect(page.locator('.mist')).toHaveCSS('animation-play-state', 'running');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.mist')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.pause')).toBeHidden();
  await page.locator('.atlas-choice').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.map-toggle')).toBeFocused();
  await expect(page.locator('.atlas-choice')).toBeHidden();
});

test('changed builds trace only real deltas and keep the same ridge across pages', async ({
  page,
}) => {
  await page.goto('/');
  const agent = page.locator('.pin[href="#note-agent-graph"]');
  const choice = page.locator('.atlas-choice');
  await page.locator('.map-toggle').click();
  await expect(choice).toBeVisible();
  await expect(page.locator('.pin[data-changes]')).toHaveCount(0);
  await page.evaluate(() => {
    const key = 'the40thieves.atlas.v1';
    const record = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<
      string,
      { head: string; release: string; guides: string }
    >;
    record['agent-graph'].head = 'old';
    record['agent-graph'].guides = 'old';
    const released = document.querySelector<HTMLAnchorElement>('.pin[data-release]');
    if (released) record[released.hash.slice(6)].release = 'previous-release';
    delete record['the40thieves-dev'];
    localStorage.setItem(key, JSON.stringify(record));
  });
  await page.reload();
  if (!(await choice.isVisible())) await page.locator('.map-toggle').click();
  await expect(agent).toHaveAttribute('data-changes', /New commit/);
  if (await agent.getAttribute('data-guides'))
    await expect(agent).toHaveAttribute('data-changes', /Docs updated/);
  await expect(page.locator('.approach.changed')).toHaveCount(1);
  await expect(page.locator('.pin.released')).toHaveCount(1);
  await expect(page.locator('.pin[href="#note-the40thieves-dev"]')).toHaveAttribute(
    'data-changes',
    'New project',
  );
  await choice.selectOption('agent-graph');
  const id = await agent.getAttribute('data-head');
  const ridge = await page.locator('#ridge-agent-graph').getAttribute('d');
  await expect(page.locator('.approach.selected')).toHaveCount(1);
  await page.locator('.open-project').click();
  await expect(page.locator('.stamp')).toHaveAttribute(
    'href',
    'https://github.com/The-40-Thieves/agent-graph/commit/' + String(id),
  );
  await expect(page.locator('.stamp path').first()).toHaveAttribute('d', ridge ?? 'missing');
  await page.locator('.atlas-return a').first().click();
  await expect(choice).toBeVisible();
  await expect(choice).toHaveValue('agent-graph');
  await expect(agent).toHaveAttribute('aria-current', 'true');
});

test('forward revisits the right note and mobile Back restores the picker', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const first = page.locator('.pin[href="#note-agent-graph"]');
  const second = page.locator('.pin[href="#note-codecalc"]');
  await first.press('Enter');
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  await second.press('Enter');
  await expect(page.locator('#note-codecalc summary')).toBeFocused();
  await page.goBack();
  await expect(second).toBeFocused();
  await page.goBack();
  await expect(first).toBeFocused();
  await page.goForward();
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goBack();
  const select = page.locator('.atlas-choice');
  await expect(select).toBeFocused();
  await expect(select).toHaveValue('agent-graph');
  await expect(select).toBeInViewport();
});

test('short phone screens show the restored project picker', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 540 });
  await page.goto('/agent-graph/');
  await page.locator('.atlas-return a').first().click();
  const select = page.locator('.atlas-choice');
  await expect(select).toBeFocused();
  await expect(select).toHaveValue('agent-graph');
  await expect(select).toBeInViewport({ ratio: 1 });
});

test('field notes keep native link navigation when history writes fail', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined });
    history.pushState = () => {
      throw new DOMException('History unavailable', 'SecurityError');
    };
  });
  await page.setViewportSize({ width: 360, height: 580 });
  await page.goto('/');
  const filter = page.locator('#repo-filter');
  await filter.fill('unmatched-project');
  await page.locator('.map-toggle').click();
  await page.locator('.mobile summary').click();
  const origin = page.locator('.mobile a[href="#note-agent-graph"]');
  await origin.press('Enter');
  await expect(page).toHaveURL(/#note-agent-graph$/);
  const note = page.locator('#note-agent-graph summary');
  await expect(note).toBeFocused();
  await page.goBack();
  await expect(origin).toBeFocused();
  await expect(filter).toHaveValue('unmatched-project');
  await page.goForward();
  await expect(note).toBeFocused();
  await expect(filter).toHaveValue('');
});

for (const legacy of [true, false]) {
  test(
    'native history steps through multiple notes ' +
      (legacy ? 'without entry keys' : 'with repeated project visits'),
    async ({ page }) => {
      await page.addInitScript((legacy) => {
        if (legacy) Object.defineProperty(window, 'navigation', { value: { currentEntry: null } });
        history.pushState = history.replaceState = () => {
          throw new DOMException('Unavailable', 'SecurityError');
        };
      }, legacy);
      await page.goto('/');
      const pin = (slug: string) => page.locator('.pin[href="#note-' + slug + '"]');
      const note = (slug: string) => page.locator('#note-' + slug + ' summary');
      const filter = page.locator('#repo-filter');
      await filter.fill('unmatched-project');
      const first = 'agent-graph';
      const second = 'codecalc';
      const last = legacy ? 'reliquary-tc' : first;
      for (const slug of [first, second, last]) {
        await pin(slug).press('Enter');
        await expect(note(slug)).toBeFocused();
      }
      await page.evaluate(() => {
        history.go(-2);
      });
      await expect(note(first)).toBeFocused();
      await page.goBack();
      await expect(pin(first)).toBeFocused();
      await expect(filter).toHaveValue('unmatched-project');
      await page.evaluate(() => {
        history.go(3);
      });
      await expect(note(last)).toBeFocused();
      await page.goBack();
      await expect(pin(last)).toBeFocused();
      await page.goBack();
      await expect(pin(second)).toBeFocused();
      await page.goForward();
      await expect(note(second)).toBeFocused();
      await page.goBack();
      await expect(pin(second)).toBeFocused();
      await page.goBack();
      await expect(pin(first)).toBeFocused();
      await expect(filter).toHaveValue('unmatched-project');
    },
  );
}

test('same-fragment jumps include the original note with history writes disabled', async ({
  page,
}) => {
  await page.addInitScript(() => {
    history.pushState = history.replaceState = () => {
      throw new DOMException('Unavailable', 'SecurityError');
    };
  });
  await page.goto('/#note-agent-graph');
  const first = page.locator('#note-agent-graph summary');
  const second = page.locator('#note-codecalc summary');
  await expect(first).toBeFocused();
  await page.locator('.pin[href="#note-codecalc"]').press('Enter');
  await expect(second).toBeFocused();
  await page.locator('.pin[href="#note-agent-graph"]').press('Enter');
  await expect(first).toBeFocused();
  await page.evaluate(() => {
    history.go(-2);
  });
  await page.waitForFunction(() => window.navigation.currentEntry?.index === 0);
  await expect(first).toBeFocused();
  await page.goForward();
  await expect(second).toBeFocused();
});

test('ambiguous native jumps without entry keys keep the destination note', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'navigation', { value: { currentEntry: null } });
    history.replaceState = history.pushState = () => {
      throw new DOMException('Unavailable', 'SecurityError');
    };
  });
  await page.goto('/');
  const note = (slug: string) => page.locator('#note-' + slug + ' summary');
  for (const slug of ['agent-graph', 'codecalc', 'agent-graph', 'reliquary-tc', 'caravanserai']) {
    await page.locator('.pin[href="#note-' + slug + '"]').press('Enter');
    await expect(note(slug)).toBeFocused();
  }
  await page.evaluate(() => {
    history.go(-2);
  });
  await expect(note('agent-graph')).toBeFocused();
  await page.goBack();
  await expect(note('codecalc')).toBeFocused();
  await page.goBack();
  await expect(note('agent-graph')).toBeFocused();
});

test('a detour through the project directory preserves earlier native return points', async ({
  page,
}) => {
  await page.addInitScript(() => {
    history.pushState = history.replaceState = () => {
      throw new DOMException('Unavailable', 'SecurityError');
    };
  });
  await page.goto('/');
  await page.locator('.pin[href="#note-agent-graph"]').press('Enter');
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  const filter = page.locator('#repo-filter');
  await filter.fill('unmatched-project');
  const pin = page.locator('.pin[href="#note-codecalc"]');
  await pin.press('Enter');
  await expect(page.locator('#note-codecalc summary')).toBeFocused();
  await page.locator('.skip-points').press('Enter');
  await expect(page).toHaveURL(/#projects$/);
  await page.goBack();
  await expect(page.locator('#note-codecalc summary')).toBeFocused();
  await page.goBack();
  await expect(pin).toBeFocused();
  await expect(filter).toHaveValue('unmatched-project');
});

test('new native links replace discarded Forward entries and keep the skip link working', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'navigation', { value: { currentEntry: null } });
    history.pushState = history.replaceState = () => {
      throw new DOMException('Unavailable', 'SecurityError');
    };
  });
  await page.goto('/');
  const skip = page.locator('.skip-points');
  await skip.press('Enter');
  await expect(page).toHaveURL(/#projects$/);
  const pin = page.locator('.pin[href="#note-codecalc"]');
  const filter = page.locator('#repo-filter');
  for (const value of ['missing-one', 'missing-two']) {
    await filter.fill(value);
    await pin.press('Enter');
    await expect(page.locator('#note-codecalc summary')).toBeFocused();
    await page.goBack();
    await expect(pin).toBeFocused();
    await expect(filter).toHaveValue(value);
  }
  await page.goForward();
  await expect(page.locator('#note-codecalc summary')).toBeFocused();
  await page.locator('.skip-link').first().press('Enter');
  await expect(page).toHaveURL(/#main-content$/);
  await page.goBack();
  await expect(page.locator('#note-codecalc summary')).toBeFocused();
  await skip.press('Enter');
  await expect(page).toHaveURL(/#projects$/);
  await expect(page.locator('#projects')).toBeInViewport();
  await expect(filter).toHaveValue('');
});

for (const legacy of [true, false]) {
  test(
    'a new link after a Forward jump preserves every crossed pin ' +
      (legacy ? 'without keys' : 'with keys'),
    async ({ page }) => {
      await page.addInitScript((legacy) => {
        if (legacy) Object.defineProperty(window, 'navigation', { value: { currentEntry: null } });
        history.pushState = history.replaceState = () => {
          throw new DOMException('Unavailable', 'SecurityError');
        };
      }, legacy);
      await page.goto('/');
      const pin = (slug: string) => page.locator('.pin[href="#note-' + slug + '"]');
      const note = (slug: string) => page.locator('#note-' + slug + ' summary');
      const filter = page.locator('#repo-filter');
      await filter.fill('missing-first');
      await pin('agent-graph').press('Enter');
      await expect(note('agent-graph')).toBeFocused();
      await filter.fill('missing-second');
      await pin('codecalc').press('Enter');
      await expect(note('codecalc')).toBeFocused();
      await page.goBack();
      await expect(pin('codecalc')).toBeFocused();
      await page.goBack();
      await expect(pin('agent-graph')).toBeFocused();
      await page.evaluate(() => {
        history.go(2);
      });
      await expect(note('codecalc')).toBeFocused();
      await page.locator('.skip-points').press('Enter');
      await expect(page).toHaveURL(/#projects$/);
      await page.goBack();
      await expect(note('codecalc')).toBeFocused();
      await page.goBack();
      await expect(pin('codecalc')).toBeFocused();
      await expect(filter).toHaveValue('missing-second');
      await page.goBack();
      await expect(pin('agent-graph')).toBeFocused();
      await expect(filter).toHaveValue('missing-first');
    },
  );
}

test('a Back jump discards the entire native branch without entry keys', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'navigation', { value: { currentEntry: null } });
    history.pushState = history.replaceState = () => {
      throw new DOMException('Unavailable', 'SecurityError');
    };
  });
  await page.goto('/#projects');
  const pin = page.locator('.pin[href="#note-codecalc"]');
  for (const slug of ['agent-graph', 'codecalc']) {
    await page.locator('.pin[href="#note-' + slug + '"]').press('Enter');
    await expect(page.locator('#note-' + slug + ' summary')).toBeFocused();
  }
  await page.evaluate(() => {
    history.go(-2);
  });
  await expect(page).toHaveURL(/#projects$/);
  const filter = page.locator('#repo-filter');
  await filter.fill('new-branch');
  await pin.press('Enter');
  await expect(page.locator('#note-codecalc summary')).toBeFocused();
  await page.goBack();
  await expect(pin).toBeFocused();
  await expect(filter).toHaveValue('new-branch');
});

test('a late cancellation cannot turn Back into a fresh native visit', async ({ page }) => {
  await page.addInitScript(() => {
    history.pushState = history.replaceState = () => {
      throw new DOMException('Unavailable', 'SecurityError');
    };
  });
  await page.goto('/#projects');
  const pin = page.locator('.pin[href="#note-agent-graph"]');
  await pin.press('Enter');
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  await page.evaluate(() => {
    window.addEventListener(
      'click',
      (event) => {
        event.preventDefault();
      },
      { once: true },
    );
  });
  await page.locator('.skip-points').press('Enter');
  await expect(page).toHaveURL(/#note-agent-graph$/);
  await page.goBack();
  await expect(pin).toBeFocused();
});

for (const detour of [false, true]) {
  test(
    detour
      ? 'ambiguous skip destinations keep native Forward navigation'
      : 'skip links before the first note preserve the return point',
    async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'navigation', { value: { currentEntry: null } });
        history.pushState = history.replaceState = () => {
          throw new DOMException('Unavailable', 'SecurityError');
        };
      });
      await page.goto(detour ? '/#projects' : '/');
      const pin = page.locator('.pin[href="#note-agent-graph"]');
      const filter = page.locator('#repo-filter');
      const skip = page.locator('.skip-points');
      if (!detour) {
        await skip.press('Enter');
        await expect(page).toHaveURL(/#projects$/);
        await pin.press('Enter');
        await expect(page.locator('#note-agent-graph summary')).toBeFocused();
        await page.goBack();
        await expect(pin).toBeFocused();
        await page.goBack();
        await expect(page).toHaveURL(/\/$/);
      }
      await filter.fill('missing-revisit');
      await pin.press('Enter');
      await expect(page.locator('#note-agent-graph summary')).toBeFocused();
      if (detour) {
        await skip.press('Enter');
        await expect(page).toHaveURL(/#projects$/);
        await page.goBack();
        await expect(page.locator('#note-agent-graph summary')).toBeFocused();
        await page.goForward();
        await expect(page).toHaveURL(/#projects$/);
        await expect(page.locator('#projects')).toBeInViewport();
        await expect(filter).toHaveValue('');
        return;
      }
      await page.goBack();
      await expect(pin).toBeFocused();
      await expect(filter).toHaveValue('missing-revisit');
    },
  );
}

for (const [start, destination, expected] of [
  ['/?view=all', '/?view=all#projects', 'auto'],
  ['/projects/', '/projects/#projects', 'smooth'],
  ['/', '/projects/#projects', 'smooth'],
  ['/', '/?view=all#projects', 'smooth'],
] as const) {
  test(`directory history uses ${expected} scrolling between ${start} and ${destination}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(start);
    await page.evaluate((url) => {
      history.pushState(null, '', url);
    }, destination);
    for (const delta of [-1, 1]) {
      await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
      const sample = await page.evaluate(
        (step) =>
          new Promise((resolve) => {
            window.addEventListener(
              'popstate',
              () => {
                resolve({
                  url: location.pathname + location.search + location.hash,
                  behavior: getComputedStyle(document.documentElement).scrollBehavior,
                });
              },
              { once: true },
            );
            history.go(step);
          }),
        delta,
      );
      expect(sample).toEqual({ url: delta === -1 ? start : destination, behavior: expected });
    }
    await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
  });
}

test('a repeated directory skip finishes before Back and Forward', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
  const skip = page.locator('.skip-points');
  await skip.press('Enter');
  await expect(page.locator('#projects')).toBeInViewport();
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await skip.press('Enter');
  // Sample the first paint of each history entry. A smooth scroll toward
  // Home can otherwise outlive Forward and pull the directory offscreen.
  await page.evaluate(() => {
    window.addEventListener('popstate', () => {
      const name = location.hash ? 'forward' : 'back';
      requestAnimationFrame(() => {
        document.documentElement.dataset[name] = String(window.scrollY);
      });
    });
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-back', '0');
  await page.goForward();
  await expect(page).toHaveURL(/#projects$/);
  await expect(page.locator('html')).toHaveAttribute('data-forward', /^[1-9]/);
  await expect(page.locator('#projects')).toBeInViewport();
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
});

test('the changed segment waits for the ridge to reach it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1280 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  await page.evaluate(() => {
    const key = 'the40thieves.atlas.v1';
    const record = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<
      string,
      { head: string }
    >;
    record['agent-graph'].head = 'old';
    localStorage.setItem(key, JSON.stringify(record));
  });
  await page.reload();
  const changed = page.locator('.approach.changed');
  await expect(page.locator('.dawn')).toHaveAttribute('data-survey', '');
  await expect(changed).toHaveCSS('animation-name', 'none');
  await page.locator('.pin[href="#note-agent-graph"]').focus();
  await expect(changed).toHaveClass(/selected/);
  await expect(changed).toHaveCSS('animation-name', 'none');
  await expect(changed).toHaveCSS('opacity', '0');
  await page.evaluate(() => {
    window.scrollTo({ top: 560, behavior: 'instant' });
  });
  await expect(changed).toHaveCSS('animation-name', /survey/);
  await expect(changed).toHaveCSS('opacity', '1');
  await page.keyboard.press('Escape');
  await expect(changed).toHaveCSS('animation-name', /fade-trace/);
});

test('without a 2D canvas, changed commits animate on the static route', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null });
    localStorage.setItem(
      'the40thieves.atlas.v1',
      JSON.stringify({ 'agent-graph': { head: 'old', release: '', guides: null } }),
    );
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.approach.changed')).toHaveCSS('animation-name', /fade-trace/);
  await expect(page.locator('.dawn')).not.toHaveAttribute('data-survey');
});

test('Back keeps the visible pin center at the lower edge of the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 520 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const pin = page.locator('.pin[href="#note-agent-graph"]');
  const offset = await pin.evaluate((link) => {
    const rect = link.getBoundingClientRect();
    window.scrollBy({ top: rect.top + rect.height / 2 - innerHeight + 8, behavior: 'instant' });
    return window.scrollY;
  });
  const rect = await pin.boundingBox();
  if (!rect) throw Error('Missing pin');
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  await page.goBack();
  await expect(pin).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(offset);
});

test('keyboard return keeps the selected point clear of the sticky header', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 620 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const pin = page.locator('.pin[href="#note-agent-graph"]');
  await pin.focus();
  await pin.evaluate((link) => {
    const rect = link.getBoundingClientRect();
    window.scrollBy({ top: rect.top + rect.height / 2 - 10, behavior: 'instant' });
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  await page.goBack();
  await expect(pin).toBeFocused();
  await expect
    .poll(() =>
      pin.evaluate((link) => {
        const header = document.querySelector('.masthead')?.getBoundingClientRect().bottom ?? 0;
        return link.getBoundingClientRect().top > header;
      }),
    )
    .toBe(true);
});

test('a late skip notification cannot pull Back to the directory', async ({ page }) => {
  await page.addInitScript(() => {
    // Reproduce Chromium committing Back before delivering the outgoing hashchange.
    // Native scroll restoration would mask a missing app-level correction.
    history.scrollRestoration = 'manual';
    window.addEventListener(
      'hashchange',
      (event) => {
        if (event.isTrusted && event.newURL.endsWith('#main-content'))
          event.stopImmediatePropagation();
      },
      true,
    );
  });
  await page.goto('/');
  await page.locator('.skip-points').press('Enter');
  await expect(page.locator('#projects')).toBeInViewport();
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.locator('.skip-link').first().press('Enter');
  await expect(page).toHaveURL(/#main-content$/);
  await page.locator('#projects').evaluate((el) => {
    el.scrollIntoView({ behavior: 'instant' });
  });
  await expect(page.locator('#projects')).toBeInViewport();
  await page.evaluate(() => {
    const newURL = location.href;
    window.addEventListener(
      'popstate',
      () => {
        window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: location.href, newURL }));
        document.documentElement.dataset.delayedSkip = 'delivered';
      },
      { once: true },
    );
  });
  await page.goBack();
  await expect(page.locator('html')).toHaveAttribute('data-delayed-skip', 'delivered');
  await expect(page).toHaveURL(/#projects$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('#projects')).not.toBeInViewport();
});

test('Back preserves a deliberate scroll away from the project directory', async ({ page }) => {
  await page.goto('/');
  await page.locator('.skip-points').press('Enter');
  await expect(page.locator('#projects')).toBeInViewport();
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await expect(page.locator('#projects')).not.toBeInViewport();
  await page.locator('.skip-link').first().press('Enter');
  await expect(page).toHaveURL(/#main-content$/);
  await page.goBack();
  await expect(page).toHaveURL(/#projects$/);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            resolve();
          }),
        ),
      ),
  );
  await expect(page.locator('#projects')).not.toBeInViewport();
  // A later Forward has no new click and must not reuse the first return offset.
  await page.evaluate(() => {
    window.scrollTo({ top: 410, behavior: 'instant' });
  });
  await expect(page.locator('#projects')).toBeInViewport();
  await page.goForward();
  await expect(page).toHaveURL(/#main-content$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/#projects$/);
  await expect.poll(() => page.evaluate(() => Math.abs(window.scrollY - 410))).toBeLessThan(5);
});

test('a cancelled skip link does not obscure a same-fragment jump', async ({ page }) => {
  await page.addInitScript(() => {
    history.pushState = history.replaceState = () => {
      throw new DOMException('Unavailable', 'SecurityError');
    };
  });
  await page.goto('/');
  const filter = page.locator('#repo-filter');
  await filter.fill('missing-first');
  for (const slug of ['agent-graph', 'codecalc', 'agent-graph']) {
    await page.locator('.pin[href="#note-' + slug + '"]').press('Enter');
    await expect(page.locator('#note-' + slug + ' summary')).toBeFocused();
  }
  await page.evaluate(() => {
    window.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
      },
      { once: true },
    );
  });
  await page.locator('.skip-points').press('Enter');
  await page.evaluate(() => {
    history.go(-2);
  });
  await page.waitForFunction(() => window.navigation.currentEntry?.index === 1);
  await expect(page.locator('#note-agent-graph summary')).toBeFocused();
  await page.goBack();
  await expect(page.locator('.pin[href="#note-agent-graph"]')).toBeFocused();
  await expect(filter).toHaveValue('missing-first');
});

test('the project return link has a real target without scripts', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto('/agent-graph/');
  await page.locator('.atlas-return a').first().click();
  await expect(page.locator('#atlas-agent-graph')).toBeInViewport();
  await page.close();
});
