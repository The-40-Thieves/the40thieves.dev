import type { ClientDirective } from 'astro';

// Idle callbacks can run before first paint, putting React in competition with
// the header. Never wait for paint if the visitor is already using the form.
function waitForPaint(island: HTMLElement) {
  return new Promise<void>((resolve) => {
    let observer: PerformanceObserver | undefined;
    let started = false;
    function start() {
      if (started) return;
      started = true;
      clearTimeout(deadline);
      observer?.disconnect();
      island.removeEventListener('focusin', start);
      island.removeEventListener('pointerdown', start);
      resolve();
    }

    const deadline = window.setTimeout(start, 1000);
    island.addEventListener('focusin', start);
    island.addEventListener('pointerdown', start);
    if (island.contains(document.activeElement)) {
      start();
      return;
    }
    if (
      typeof PerformanceObserver !== 'undefined' &&
      Array.isArray(PerformanceObserver.supportedEntryTypes) &&
      PerformanceObserver.supportedEntryTypes.includes('paint')
    ) {
      observer = new PerformanceObserver((list) => {
        if (list.getEntriesByName('first-contentful-paint').length) start();
      });
      observer.observe({ type: 'paint', buffered: true });
    } else {
      requestAnimationFrame(() => requestAnimationFrame(start));
    }
  });
}

// Keep Astro in charge of its import retry and hydration-error event. Its
// island awaits the directive, so return the entire chain to that caller.
export default async function afterPaint(...[load, , island]: Parameters<ClientDirective>) {
  await waitForPaint(island);
  const hydrate = await load();
  await hydrate();
}
