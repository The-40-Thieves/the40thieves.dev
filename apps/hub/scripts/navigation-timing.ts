// Keep each pair in the same palette. Reverse the order every two pairs so
// both palettes see both orders and the first cold visit keeps system routing.
export function alexandriaVisits(args: string[]) {
  if (args.length > 1 || (args.length === 1 && args[0] !== '--compare-proxy')) {
    throw new Error('Usage: node apps/hub/scripts/measure-alexandria.mjs [--compare-proxy]');
  }
  return Array.from({ length: 10 }, (_, i) => {
    const visit = { pair: i + 1, theme: i % 2 ? 'dark' : 'light' };
    const system = { ...visit, routing: 'system' };
    if (!args.length) return [system];
    const direct = { ...visit, routing: 'direct' };
    return i % 4 < 2 ? [system, direct] : [direct, system];
  }).flat();
}

// CDP wallTime is epoch seconds. Performance.timeOrigin is epoch milliseconds.
// Compare only requests dispatched during this visit, before the Escape cutoff.
export function searchDispatchMs(wallTime: number | null, timeOrigin: number, inputMs: number) {
  if (wallTime == null || !Number.isFinite(inputMs)) return null;
  const start = wallTime * 1000 - timeOrigin;
  return start >= 0 && start <= inputMs ? Math.round(start) : null;
}

type Navigation = Pick<
  PerformanceNavigationTiming,
  | 'fetchStart'
  | 'domainLookupStart'
  | 'domainLookupEnd'
  | 'connectStart'
  | 'secureConnectionStart'
  | 'connectEnd'
  | 'requestStart'
  | 'responseStart'
  | 'responseEnd'
>;

// Sent to page.evaluate. Keep this function independent of the Node environment.
export function navigationTiming(nav?: Navigation) {
  if (!nav) {
    const entry = performance.getEntriesByType('navigation').at(0);
    if (!entry || !(entry instanceof PerformanceNavigationTiming)) return null;
    nav = entry;
  }
  return {
    fetchStartMs: Math.round(nav.fetchStart),
    beforeDnsMs: Math.round(nav.domainLookupStart - nav.fetchStart),
    dnsMs: Math.round(nav.domainLookupEnd - nav.domainLookupStart),
    beforeConnectMs: Math.round(nav.connectStart - nav.domainLookupEnd),
    connectMs: Math.round(nav.connectEnd - nav.connectStart),
    tlsMs: nav.secureConnectionStart ? Math.round(nav.connectEnd - nav.secureConnectionStart) : 0,
    afterConnectMs: Math.round(nav.requestStart - nav.connectEnd),
    requestStartMs: Math.round(nav.requestStart),
    waitMs: Math.round(nav.responseStart - nav.requestStart),
    ttfbMs: Math.round(nav.responseStart),
    htmlEndMs: Math.round(nav.responseEnd),
  };
}

type ResourceTiming = {
  requestTime: number;
  proxyStart: number;
  proxyEnd: number;
  sendStart: number;
  receiveHeadersStart: number;
};

// DevTools uses monotonic seconds for timestamps and millisecond offsets for phases.
// These intervals overlap Navigation Timing. Never add them to the page's TTFB.
export function networkTiming(dispatch: number, timing?: ResourceTiming) {
  if (!timing) return null;
  const { requestTime, proxyStart, proxyEnd, sendStart, receiveHeadersStart } = timing;
  return {
    dispatchToNetworkMs: Math.round((requestTime - dispatch) * 1000),
    proxyMs: proxyStart >= 0 && proxyEnd >= proxyStart ? Math.round(proxyEnd - proxyStart) : null,
    networkToSendMs: sendStart >= 0 ? Math.round(sendStart) : null,
    sendToHeadersMs:
      sendStart >= 0 && receiveHeadersStart >= sendStart
        ? Math.round(receiveHeadersStart - sendStart)
        : null,
  };
}
