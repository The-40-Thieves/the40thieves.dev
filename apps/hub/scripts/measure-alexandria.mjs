// Manual production check. Keep timing data on this machine and never submit a query.
import { chromium } from '@playwright/test';
import { navigationTiming, networkTiming } from './navigation-timing.ts';

const pageUrl = 'https://the40thieves.dev/alexandria/try/';

async function measure(sample) {
  const { theme } = sample;
  // A new process also drops the previous sample's connection pool.
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      colorScheme: theme,
      serviceWorkers: 'block',
    });
    await page.addInitScript((palette) => {
      localStorage.setItem('the40thieves.theme', palette);
      Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
    }, theme);
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 60,
      downloadThroughput: 1_125_000,
      uploadThroughput: 585_000,
      connectionType: 'cellular4g',
    });
    const { frameTree } = await session.send('Page.getFrameTree');
    let documentRequest;
    session.on('Network.requestWillBeSent', (event) => {
      if (event.type !== 'Document' || event.frameId !== frameTree.frame.id) return;
      if (event.redirectResponse) sample.redirected = true;
      if (documentRequest || event.request.url !== pageUrl) return;
      documentRequest = { id: event.requestId, dispatch: event.timestamp };
      sample.stage = 'dispatched';
    });
    session.on('Network.responseReceived', (event) => {
      if (
        !documentRequest ||
        event.requestId !== documentRequest.id ||
        sample.redirected ||
        event.response.url !== pageUrl
      )
        return;
      // Retain only numeric timings, even if a subresource prevents the load event.
      sample.status = event.response.status;
      sample.network = networkTiming(documentRequest.dispatch, event.response.timing);
      sample.stage = 'headers';
    });
    sample.start = new Date().toISOString();
    sample.stage = 'navigating';
    const response = await page.goto(pageUrl);
    sample.status = response?.status() ?? null;
    if (sample.status !== 200 || page.url() !== pageUrl || sample.redirected) {
      sample.error = 'unexpected-response';
      return;
    }
    sample.stage = 'loaded';
    Object.assign(sample, await page.evaluate(navigationTiming));
    const finishPaint = await page.evaluateHandle(async () => {
      let paint = 0;
      let input = 0;
      document.addEventListener('keydown', (event) => (input = event.timeStamp), {
        capture: true,
        once: true,
      });
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) paint = entry.startTime;
      });
      observer.observe({ type: 'largest-contentful-paint', buffered: true });
      await document.fonts.ready;
      // Give late candidates five seconds after load and fonts, then end the
      // visit with a real browser input that cannot submit a search.
      await new Promise((resolve) => setTimeout(resolve, 5000));
      return () => {
        for (const entry of observer.takeRecords()) paint = entry.startTime;
        observer.disconnect();
        return { lcpMs: Math.round(paint), inputMs: Math.round(input) };
      };
    });
    await page.keyboard.press('Escape');
    const timings = await page.evaluate((readPaint) => {
      const [nav] = performance.getEntriesByType('navigation');
      const resources = performance
        .getEntriesByType('resource')
        .filter((entry) => new URL(entry.name).origin === location.origin);
      const styles = resources.filter((entry) => new URL(entry.name).pathname.endsWith('.css'));
      const finish = (pattern) => {
        const matches = resources.filter((entry) => pattern.test(new URL(entry.name).pathname));
        return matches.length
          ? Math.round(Math.max(...matches.map((entry) => entry.responseEnd)))
          : null;
      };
      return {
        renderedTheme: document.documentElement.dataset.theme,
        htmlEndMs: Math.round(nav.responseEnd),
        stylesheets: styles.length,
        cssStartMs: styles.length ? Math.round(styles[0].startTime) : null,
        cssEndMs: finish(/\.css$/),
        summitEndMs: finish(/\/brand\/summit-/),
        fontEndMs: finish(/\/fonts\/inter-core\.woff2$/),
        ...readPaint(),
      };
    }, finishPaint);
    await finishPaint.dispose();
    Object.assign(sample, timings);
    if (
      sample.network?.networkToSendMs == null ||
      !timings.lcpMs ||
      !timings.inputMs ||
      timings.lcpMs > timings.inputMs ||
      timings.renderedTheme !== theme ||
      !timings.cssEndMs ||
      !timings.summitEndMs ||
      !timings.fontEndMs
    ) {
      sample.error = 'incomplete-measurement';
    } else {
      sample.stage = 'measured';
    }
  } finally {
    await browser.close();
  }
}

for (let i = 0; i < 10; i++) {
  const sample = {
    start: new Date().toISOString(),
    theme: i % 2 ? 'dark' : 'light',
    stage: 'setup',
    redirected: false,
    network: null,
    status: null,
    error: null,
  };
  try {
    await measure(sample);
  } catch (error) {
    // Keep the output free of browser error text, which may contain full URLs.
    sample.error =
      error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'browser-error';
  }
  console.log(JSON.stringify(sample));
  if (sample.error) process.exitCode = 1;
}
