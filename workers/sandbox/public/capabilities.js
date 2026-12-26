// Shared between the sandbox and bundled client. No device identifiers leave this page.
/** @param {number|undefined} memory */
export function capabilityTier(memory) {
  if (!memory || !Number.isFinite(memory) || memory <= 0) return 'standard';
  if (memory < 2) return 'lite';
  if (memory < 8) return 'standard';
  return 'full';
}
export function capabilities() {
  const memory = Reflect.get(navigator, 'deviceMemory');
  return {
    tier: capabilityTier(typeof memory === 'number' ? memory : undefined),
    storage: typeof navigator.storage?.getDirectory === 'function',
    gpu: 'gpu' in navigator,
  };
}
export function describeDevice() {
  const device = capabilities();
  document.documentElement.dataset.tier = device.tier;
  document.documentElement.dataset.localFiles = device.storage ? 'available' : 'unavailable';
  return device;
}
