import type { Metric } from 'web-vitals';
import { POSTHOG_CAPTURE_URL, POSTHOG_TOKEN } from '../lib/analytics.ts';

type Name = Exclude<Metric['name'], 'TTFB'>;
type Values = Partial<Record<`$web_vitals_${Name}_value`, number>>;

// Skip measurement on browsers without randomUUID, including on restoration.
export function newViewId(source: Partial<Crypto> = crypto): string | undefined {
  return source.randomUUID?.();
}

/** Only changed numeric values are retained. Never serialize entries, targets or input text. */
export function observeVitals(path: string, initialId: string, allowed: () => boolean): void {
  let view: string | undefined = initialId;
  const pending = new Map<keyof Values, number>();
  let sent: Values = {};
  let hidden = document.visibilityState === 'hidden';
  let firstForeground = !hidden;
  // A slow module may start after the first hide. Buffered measurements are
  // eligible then only if this document has already been visible.
  let foregrounded =
    !hidden ||
    performance.getEntriesByType('visibility-state').some((entry) => entry.name === 'visible');
  let restored = false;
  function collect({ name, value }: Pick<Metric, 'name' | 'value'>) {
    if (name === 'TTFB' || !Number.isFinite(value) || value < 0) return;
    const key = `$web_vitals_${name}_value` as const;
    // Several estimates can arrive before the next hide, including a reversal.
    if (sent[key] === value) pending.delete(key);
    else pending.set(key, value);
    // An observer installed after a hide may still deliver buffered entries.
    if (hidden) queueMicrotask(flush);
  }

  function flush() {
    if (!hidden || !foregrounded) return;
    if (!pending.size) return;
    const values = Object.fromEntries(pending);
    pending.clear();
    if (!view || !allowed()) return;
    Object.assign(sent, values);
    const body = JSON.stringify({
      api_key: POSTHOG_TOKEN,
      event: '$web_vitals',
      distinct_id: view,
      timestamp: new Date().toISOString(),
      properties: {
        $process_person_profile: false,
        $lib: 'the40thieves-hub',
        $host: location.host,
        $pathname: path,
        ...values,
      },
    });
    void fetch(POSTHOG_CAPTURE_URL, {
      method: 'POST',
      body,
      keepalive: true,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }).catch(() => {
      // Offline and blocked requests are dropped without local storage or retries.
    });
  }
  // The library finalizes INP and CLS in capture. Flush in the bubble phase.
  document.addEventListener('visibilitychange', () => {
    hidden = document.visibilityState === 'hidden';
    if (!hidden) {
      foregrounded = true;
      return;
    }
    if (firstForeground) {
      firstForeground = false;
      // Preserve the first visible paint even if the library is still in flight.
      // Leave prerenders and cache restores to the library's adjusted clock.
      if (!pending.has('$web_vitals_FCP_value')) {
        const nav = performance.getEntriesByType('navigation')[0] as
          PerformanceNavigationTiming | undefined;
        const paint = performance.getEntriesByName('first-contentful-paint', 'paint').at(0);
        const firstHidden = performance
          .getEntriesByType('visibility-state')
          .find((entry) => entry.name === 'hidden');
        if (
          paint &&
          (!firstHidden || paint.startTime < firstHidden.startTime) &&
          !(nav && 'activationStart' in nav && nav.activationStart)
        )
          collect({ name: 'FCP', value: paint.startTime });
      }
    }
    flush();
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    restored = true;
    pending.clear();
    sent = {};
    hidden = document.visibilityState === 'hidden';
    foregrounded = !hidden;
    firstForeground = false;
    view = newViewId();
  });
  void import('web-vitals')
    .then(({ onFCP, onLCP, onCLS, onINP }) => {
      // A late observer missed pageshow and would replay the original document's
      // buffered entries under a new ID. Only already-installed observers can reset.
      if (restored || !allowed()) return;
      onFCP(collect);
      onLCP(collect, { reportAllChanges: true });
      onCLS(collect, { reportAllChanges: true });
      // An input awaiting idle time can finish during the last capture listener.
      onINP(collect, { reportAllChanges: true });
    })
    .catch(() => {
      // Blocked performance observers must never interrupt navigation.
    });
}
