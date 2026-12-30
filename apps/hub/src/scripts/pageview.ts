import { POSTHOG_CAPTURE_URL, pageviewEvent } from '../lib/analytics.ts';
import { newViewId, observeVitals } from './vitals.ts';

/**
 * Send one anonymous page view. Skipped when the browser asks not to be tracked (Global
 * Privacy Control or Do Not Track) and on non-production hosts, so previews and local runs
 * never reach the shared PostHog project.
 */
function allowed(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return (
    location.origin === 'https://the40thieves.dev' &&
    !nav.globalPrivacyControl &&
    nav.doNotTrack !== '1'
  );
}

function sendPageview(): void {
  if (!allowed()) return;
  // Only prerendered public routes. An unknown 404 path can contain private data.
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const path = location.pathname;
  if (canonical?.href !== location.origin + path || path === '/404/') return;
  const distinctId = newViewId();
  if (!distinctId) return;
  // Register the lifecycle handlers before starting either network request.
  observeVitals(path, distinctId, allowed);
  const key = document.querySelector<HTMLMetaElement>('meta[name="statsig-client-key"]')?.content;
  if (key) {
    const start = () => {
      if (!allowed()) return;
      void import('./statsig.ts')
        .then(({ initializeStatsig }) => initializeStatsig(key, allowed))
        .catch(() => {
          // The site must work with third-party scripts or requests blocked.
        });
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
  }
  const event = pageviewEvent({
    url: location.href,
    referrer: document.referrer,
    // One id per page load: enough for counts and funnels by host, no cross-visit linking.
    distinctId,
    now: new Date().toISOString(),
  });
  const body = JSON.stringify(event);
  if (!navigator.sendBeacon(POSTHOG_CAPTURE_URL, new Blob([body], { type: 'text/plain' }))) {
    void fetch(POSTHOG_CAPTURE_URL, { method: 'POST', body, keepalive: true }).catch(() => {});
  }
}

sendPageview();
