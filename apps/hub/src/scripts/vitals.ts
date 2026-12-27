import { onCLS, onFCP, onINP, onLCP } from 'web-vitals';
import { POSTHOG_CAPTURE_URL, POSTHOG_TOKEN } from '../lib/analytics.ts';

type Name = 'CLS' | 'FCP' | 'INP' | 'LCP';
type Values = Partial<Record<`$web_vitals_${Name}_value`, number>>;

/** Only changed numeric values are retained. Never serialize entries, targets or input text. */
export function observeVitals(path: string, initialId: string, allowed: () => boolean): void {
  let view = initialId;
  let pending: Values = {};
  function collect({ name, value }: { name: Name; value: number }) {
    if (Number.isFinite(value) && value >= 0) pending[`$web_vitals_${name}_value`] = value;
  }
  onFCP(collect);
  onLCP(collect);
  onCLS(collect);
  onINP(collect);

  // web-vitals finalizes INP and CLS during capture. Flush after those callbacks.
  // A page that never received an interaction has no INP, not a zero score.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    const values = pending;
    pending = {};
    if (!allowed() || !Object.keys(values).length) return;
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
    view = crypto.randomUUID();
  });
}
