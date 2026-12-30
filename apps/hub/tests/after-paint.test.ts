import { afterEach, expect, test, vi } from 'vitest';
import afterPaint from '../src/scripts/after-paint';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup({ focused = false, paint = true } = {}) {
  vi.useFakeTimers();
  const island = new EventTarget() as HTMLElement;
  island.contains = () => focused;
  const disconnect = vi.fn();
  let emit!: (name: string) => void;
  class Observer {
    static supportedEntryTypes = ['paint'];
    disconnect = disconnect;
    constructor(callback: (list: Pick<PerformanceObserverEntryList, 'getEntriesByName'>) => void) {
      emit = (name) => {
        callback({ getEntriesByName: (key) => (key === name ? [new PerformanceMark(name)] : []) });
      };
    }
    observe(options: PerformanceObserverInit) {
      expect(options).toEqual({ type: 'paint', buffered: true });
    }
  }
  vi.stubGlobal('PerformanceObserver', paint ? Observer : undefined);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { activeElement: null });
  const hydrate = vi.fn(() => Promise.resolve());
  const load = vi.fn(() => Promise.resolve(hydrate));
  const ready = afterPaint(load, { name: 'TryApp', value: '' }, island);
  return { load, hydrate, emit, disconnect, island, ready };
}

test('starts immediately if the server-rendered field already has focus', async () => {
  const { load, ready } = setup({ focused: true });
  await ready;
  expect(load).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

test('uses two animation frames when paint timing is unavailable', async () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  const { load, ready } = setup({ paint: false });
  frames.shift()?.(0);
  expect(load).not.toHaveBeenCalled();
  frames.shift()?.(16);
  await ready;
  expect(load).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

for (const trigger of ['paint', 'focusin', 'pointerdown', 'timeout']) {
  test(`loads search exactly once on ${trigger} even if other signals follow`, async () => {
    const { load, hydrate, emit, disconnect, island, ready } = setup();
    emit('first-paint');
    vi.advanceTimersByTime(999);
    expect(load).not.toHaveBeenCalled();
    if (trigger === 'paint') emit('first-contentful-paint');
    else if (trigger === 'timeout') vi.advanceTimersByTime(1);
    else island.dispatchEvent(new Event(trigger));
    await ready;
    expect(load).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    emit('first-contentful-paint');
    island.dispatchEvent(new Event('focusin'));
    await Promise.resolve();
    expect(load).toHaveBeenCalledOnce();
    expect(hydrate).toHaveBeenCalledOnce();
  });
}
