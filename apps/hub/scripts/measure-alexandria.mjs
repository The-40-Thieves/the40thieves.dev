// Manual production check. Keep timing data on this machine and never submit a query.
import { chromium } from '@playwright/test';
import {
  alexandriaVisits,
  navigationTiming,
  networkTiming,
  searchDispatchMs,
} from './navigation-timing.ts';

const pageUrl = 'https://the40thieves.dev/alexandria/try/';
const visits = alexandriaVisits(process.argv.slice(2));
const comparing = visits.some((visit) => visit.routing === 'direct');

async function measure(sample) {
  const { theme } = sample;
  // A new process also drops the previous sample's connection pool.
  const browser = await chromium.launch(
    sample.routing === 'direct' ? { args: ['--no-proxy-server'] } : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      colorScheme: theme,
      serviceWorkers: 'block',
    });
    if (comparing) {
      // Apply the same interception to both halves. No remote providers or
      // third-party assets belong in this comparison.
      const origin = new URL(pageUrl).origin;
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
    }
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
    let searchDispatch = null;
    // Keep only the first hop, including when its redirect target never loads.
    const recordHeaders = (id, response) => {
      if (
        !documentRequest ||
        id !== documentRequest.id ||
        sample.redirected ||
        response.url !== pageUrl
      )
        return;
      sample.status = response.status;
      sample.network = networkTiming(documentRequest.dispatch, response.timing);
      sample.stage = 'headers';
    };
    session.on('Network.requestWillBeSent', (event) => {
      if (event.frameId !== frameTree.frame.id) return;
      if (event.type === 'Script' && searchDispatch === null && documentRequest) {
        const url = new URL(event.request.url);
        if (
          url.origin === new URL(pageUrl).origin &&
          /^\/_astro\/TryApp\.[\w-]+\.js$/.test(url.pathname)
        ) {
          // Resource Timing only publishes completed fetches. Capture the first
          // dispatch even if the download stalls or Astro retries the import.
          searchDispatch = event.wallTime;
        }
      }
      if (event.type !== 'Document') return;
      if (event.redirectResponse && event.requestId === documentRequest?.id) {
        recordHeaders(event.requestId, event.redirectResponse);
        sample.redirected = true;
        return;
      }
      if (documentRequest || event.request.url !== pageUrl) return;
      documentRequest = { id: event.requestId, dispatch: event.timestamp };
      sample.stage = 'dispatched';
    });
    session.on('Network.responseReceived', (event) =>
      recordHeaders(event.requestId, event.response),
    );
    sample.start = new Date().toISOString();
    sample.stage = 'navigating';
    const response = await page.goto(pageUrl);
    sample.stage = 'loaded';
    if (sample.redirected || page.url() !== pageUrl) {
      sample.error = 'unexpected-response';
      return;
    }
    sample.status = response?.status() ?? null;
    const navigation = await page.evaluate(navigationTiming);
    Object.assign(sample, navigation);
    if (sample.status !== 200) {
      sample.error = 'unexpected-response';
      return;
    }
    if (!navigation) {
      sample.error = 'incomplete-measurement';
      return;
    }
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
        return { lcpMs: paint, inputMs: input };
      };
    });
    await page.keyboard.press('Escape');
    const { timeOrigin, ...timings } = await page.evaluate((readPaint) => {
      const resources = performance
        .getEntriesByType('resource')
        .filter((entry) => new URL(entry.name).origin === location.origin);
      const styles = resources.filter((entry) => new URL(entry.name).pathname.endsWith('.css'));
      const start = (entry) => (entry ? Math.round(entry.startTime) : null);
      const finish = (pattern) => {
        const matches = resources.filter((entry) => pattern.test(new URL(entry.name).pathname));
        return matches.length
          ? Math.round(Math.max(...matches.map((entry) => entry.responseEnd)))
          : null;
      };
      return {
        timeOrigin: performance.timeOrigin,
        renderedTheme: document.documentElement.dataset.theme,
        firstContentfulPaintMs: start(
          performance.getEntriesByName('first-contentful-paint', 'paint')[0],
        ),
        stylesheets: styles.length,
        cssStartMs: styles.length ? Math.round(styles[0].startTime) : null,
        cssEndMs: finish(/\.css$/),
        summitEndMs: finish(/\/brand\/summit-/),
        fontEndMs: finish(/\/fonts\/inter-core\.woff2$/),
        ...readPaint(),
      };
    }, finishPaint);
    await finishPaint.dispose();
    Object.assign(sample, timings, {
      lcpMs: Math.round(timings.lcpMs),
      inputMs: Math.round(timings.inputMs),
    });
    sample.searchStartMs = searchDispatchMs(searchDispatch, timeOrigin, timings.inputMs);
    if (
      sample.network?.networkToSendMs == null ||
      timings.firstContentfulPaintMs == null ||
      sample.searchStartMs == null ||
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

for (const visit of visits) {
  const sample = {
    start: new Date().toISOString(),
    ...visit,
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
