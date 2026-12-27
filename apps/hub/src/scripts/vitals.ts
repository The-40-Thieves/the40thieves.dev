import { onCLS, onFCP, onINP, onLCP, type Metric } from 'web-vitals';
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
  let pending: Values = {};
  function collect({ name, value }: Metric) {
    if (name !== 'TTFB' && Number.isFinite(value) && value >= 0)
      pending[`$web_vitals_${name}_value`] = value;
  }
  onFCP(collect);
  onLCP(collect);
  onCLS(collect);
  // An input awaiting idle time can finish during the last capture listener.
  // Retain the latest value locally and still send only on hide.
  onINP(collect, { reportAllChanges: true });

  // web-vitals finalizes INP and CLS during capture. Flush after those callbacks.
  // A page that never received an interaction has no INP, not a zero score.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    const values = pending;
    pending = {};
    if (!view || !allowed() || !Object.keys(values).length) return;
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
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    pending = {};
    view = newViewId();
  });
}
