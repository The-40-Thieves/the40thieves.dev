// Dedicated worker. Keep the large WASM heap out of the audio callback.
self.onmessage = async ({ data: { channels, frames, pcm, target } }) => {
  try {
    const { instance } = await WebAssembly.instantiateStreaming(fetch('./forge_browser.wasm'));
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
