import { runtimeBytes } from '../runtime-cache.mjs';
// Dedicated worker. Keep the large WASM heap out of the audio callback.
self.onmessage = async (event) => {
  if (event.origin !== '' || event.source !== null || event.ports.length || event.target !== self)
    return;
  const { channels, frames, pcm, target } = event.data ?? {};
  if (
    ![1, 2].includes(channels) ||
    !Number.isInteger(frames) ||
    frames < 24000 ||
    frames > 1440000 ||
    !(pcm instanceof Float32Array) ||
    pcm.length !== channels * frames ||
    ![-14, -16, -20].includes(target)
  ) {
    self.postMessage(null);
    return;
  }
  try {
    const bytes = await runtimeBytes(
      './forge_browser.wasm',
      '61bf145f31a3dc75ca4a7a91a3c4826c4587338102b9afb284e73fed44af4a96',
    );
    const { instance } = await WebAssembly.instantiate(bytes);
    const w = instance.exports;
    const ptr = w.prepare(48000, channels, frames);
    if (!ptr) throw Error('Unsupported dimensions');
    new Float32Array(w.memory.buffer, ptr, pcm.length).set(pcm);
    if (w.master(target, -1) !== 0) throw Error('Invalid signal');
    pcm.set(new Float32Array(w.memory.buffer, ptr, pcm.length));
    w.reset();
    self.postMessage(pcm, [pcm.buffer]);
  } catch {
    self.postMessage(null);
  }
};
