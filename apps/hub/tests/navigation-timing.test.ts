import { expect, test } from 'vitest';
import {
  alexandriaVisits,
  navigationTiming,
  networkTiming,
  searchDispatchMs,
} from '../scripts/navigation-timing';

test('times search dispatch even with no response, excluding other visits and late requests', () => {
  const origin = 1_800_000_000_123;
  expect(searchDispatchMs(1_800_000_000.523, origin, 6000)).toBe(400);
  expect(searchDispatchMs(null, origin, 6000)).toBeNull();
  expect(searchDispatchMs(1_799_999_999, origin, 6000)).toBeNull();
  expect(searchDispatchMs(1_800_000_007, origin, 6000)).toBeNull();
  expect(searchDispatchMs(1_800_000_000.12275, origin, 6000)).toBeNull();
  expect(searchDispatchMs(1_800_000_006.12325, origin, 6000)).toBeNull();
  expect(searchDispatchMs(1_800_000_006.123, origin, 5999.9)).toBeNull();
  expect(searchDispatchMs(1_800_000_006.12325, origin, 6000.25)).toBe(6000);
  expect(searchDispatchMs(1_800_000_006.1235, origin, 6000.75)).toBe(6001);
});

test('the default cold probe never opts out of system routing', () => {
  const visits = alexandriaVisits([]);
  expect(visits).toHaveLength(10);
  expect(visits.every((visit) => visit.routing === 'system')).toBe(true);
  expect(() => alexandriaVisits(['--direct'])).toThrow('Usage');
  expect(() => alexandriaVisits(['--compare-proxy', 'other'])).toThrow('Usage');
});

test('the comparison pairs routes by theme and varies their order', () => {
  const visits = alexandriaVisits(['--compare-proxy']);
  expect(visits).toHaveLength(20);
  expect(visits[0]?.routing).toBe('system');
  for (const baseline of alexandriaVisits([])) {
    const pair = visits.filter((visit) => visit.pair === baseline.pair);
    expect(pair).toContainEqual(baseline);
    expect(pair).toContainEqual({ ...baseline, routing: 'direct' });
  }
  for (const theme of ['dark', 'light']) {
    const first = visits.filter((visit, i) => i % 2 === 0 && visit.theme === theme);
    expect(first).toHaveLength(5);
    expect(new Set(first.map((visit) => visit.routing)).size).toBe(2);
  }
});

const navigation = {
  fetchStart: 2,
  domainLookupStart: 2680,
  domainLookupEnd: 2684,
  connectStart: 2686,
  secureConnectionStart: 2702,
  connectEnd: 2723,
  requestStart: 2728,
  responseStart: 3545,
  responseEnd: 3565,
};

test('a missing navigation entry yields no timings', () => {
  expect(navigationTiming()).toBeNull();
});

test('separates a pre-DNS stall from request wait without counting TLS twice', () => {
  // Synthetic split of the unobserved intervals from a 3,545 ms TTFB.
  expect(navigationTiming(navigation)).toEqual({
    fetchStartMs: 2,
    beforeDnsMs: 2678,
    dnsMs: 4,
    beforeConnectMs: 2,
    connectMs: 37,
    tlsMs: 21,
    afterConnectMs: 5,
    requestStartMs: 2728,
    waitMs: 817,
    ttfbMs: 3545,
    htmlEndMs: 3565,
  });
});

test('distinguishes the same TTFB on a reused connection with a long response wait', () => {
  expect(
    navigationTiming({
      ...navigation,
      domainLookupStart: 2,
      domainLookupEnd: 2,
      connectStart: 2,
      secureConnectionStart: 0,
      connectEnd: 2,
      requestStart: 4,
    }),
  ).toMatchObject({
    beforeDnsMs: 0,
    connectMs: 0,
    tlsMs: 0,
    afterConnectMs: 2,
    waitMs: 3541,
    ttfbMs: 3545,
  });
});

test('converts only DevTools clock deltas from seconds and exports durations only', () => {
  const timing = {
    requestTime: 100.125,
    proxyStart: 0.2,
    proxyEnd: 2100.4,
    sendStart: 2150.1,
    receiveHeadersStart: 2211.3,
    extra: 'not recorded',
  };
  expect(networkTiming(100, timing)).toEqual({
    dispatchToNetworkMs: 125,
    proxyMs: 2100,
    networkToSendMs: 2150,
    sendToHeadersMs: 61,
  });
});

test('distinguishes absent DevTools timings from a measured zero', () => {
  expect(networkTiming(10)).toBeNull();
  expect(
    networkTiming(10, {
      requestTime: 10,
      proxyStart: -1,
      proxyEnd: -1,
      sendStart: 0,
      receiveHeadersStart: -1,
    }),
  ).toEqual({
    dispatchToNetworkMs: 0,
    proxyMs: null,
    networkToSendMs: 0,
    sendToHeadersMs: null,
  });
});
