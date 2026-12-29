// Manual production check. Keep timing data on this machine and never submit a query.
import { chromium } from '@playwright/test';

const pageUrl = 'https://the40thieves.dev/alexandria/try/';

async function measure(theme) {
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
    const start = new Date().toISOString();
    const response = await page.goto(pageUrl);
    if (response?.status() !== 200 || page.url() !== pageUrl)
      throw new Error('Playground unavailable');
    const timings = await page.evaluate(async () => {
      let paint = 0;
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) paint = entry.startTime;
      });
      observer.observe({ type: 'largest-contentful-paint', buffered: true });
      await document.fonts.ready;
      await new Promise((resolve) => setTimeout(resolve, 1000));
      observer.disconnect();
      const [nav] = performance.getEntriesByType('navigation');
      const resources = performance.getEntriesByType('resource');
      const styles = resources.filter((entry) => new URL(entry.name).pathname.endsWith('.css'));
      const finish = (pattern) => {
        const matches = resources.filter((entry) => pattern.test(new URL(entry.name).pathname));
        return matches.length
          ? Math.round(Math.max(...matches.map((entry) => entry.responseEnd)))
          : null;
      };
      return {
        theme: document.documentElement.dataset.theme,
        dnsMs: Math.round(nav.domainLookupEnd - nav.domainLookupStart),
        connectMs: Math.round(nav.connectEnd - nav.connectStart),
        tlsMs: nav.secureConnectionStart
          ? Math.round(nav.connectEnd - nav.secureConnectionStart)
          : 0,
        waitMs: Math.round(nav.responseStart - nav.requestStart),
        ttfbMs: Math.round(nav.responseStart),
        htmlEndMs: Math.round(nav.responseEnd),
        stylesheets: styles.length,
        cssStartMs: styles.length ? Math.round(styles[0].startTime) : null,
        cssEndMs: finish(/\.css$/),
        summitEndMs: finish(/\/brand\/summit-/),
        fontEndMs: finish(/\/fonts\/inter-core\.woff2$/),
        lcpMs: Math.round(paint),
      };
    });
    console.log(JSON.stringify({ start, ...timings }));
    if (
      !timings.lcpMs ||
      timings.theme !== theme ||
      !timings.cssEndMs ||
      !timings.summitEndMs ||
      !timings.fontEndMs
    ) {
      throw new Error('Incomplete paint measurement');
    }
  } finally {
    await browser.close();
  }
}

for (let i = 0; i < 5; i++) {
  await measure('light');
  await measure('dark');
}
