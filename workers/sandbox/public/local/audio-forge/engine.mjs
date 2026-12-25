// The full lookahead limiter runs on a worker. Never block the audio render thread.
const { instance } = await WebAssembly.instantiate(
  await (await fetch('./forge-0.1.0.wasm')).arrayBuffer(),
);
const wasm = instance.exports;
self.postMessage({ ready: true });
self.onmessage = async ({ data: { channels, target, stem } }) => {
  try {
    const start = performance.now(),
      n = channels[0].length;
    let path = 'CPU';
    if (stem !== 'mix') {
      if (channels.length !== 2) throw Error('Mid and side require stereo audio.');
      const sign = stem === 'mid' ? 1 : -1;
      try {
        channels[0] = await matrixGPU(channels[0], channels[1], sign);
        path = 'WebGPU matrix + CPU';
      } catch {
        for (let i = 0; i < n; i++) channels[0][i] = (channels[0][i] + sign * channels[1][i]) * 0.5;
      }
      channels.length = 1;
    }
    const ptr = wasm.prepare(48000, channels.length, n);
    if (!ptr) throw Error('Choose 0.5–30 seconds of mono or stereo audio.');
    channels.forEach((ch, i) => new Float32Array(wasm.memory.buffer, ptr + i * n * 4, n).set(ch));
    if (wasm.master(target, -1)) throw Error('Check the audio level and duration, then try again.');
    const result = channels.map((_, i) =>
      new Float32Array(wasm.memory.buffer, ptr + i * n * 4, n).slice(),
    );
    self.postMessage(
      {
        result,
        path,
        ms: Math.round(performance.now() - start),
        bytes: wasm.memory.buffer.byteLength,
      },
      result.map((c) => c.buffer),
    );
  } catch (e) {
    self.postMessage({ error: e.message });
  } finally {
    wasm.reset();
  }
};
async function matrixGPU(left, right, sign) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'low-power' });
  if (!adapter) throw Error('No adapter');
  const device = await adapter.requestDevice();
  try {
    const size = left.byteLength;
    const make = (usage) => device.createBuffer({ size, usage });
    const buffers = [left, right].map((samples) => {
      const b = make(GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      device.queue.writeBuffer(b, 0, samples);
      return b;
    });
    const out = make(GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC),
      read = make(GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
    const module = device.createShaderModule({
      code: `
 @group(0) @binding(0) var<storage,read> l:array<f32>;
 @group(0) @binding(1) var<storage,read> r:array<f32>;
 @group(0) @binding(2) var<storage,read_write> o:array<f32>;
 @compute @workgroup_size(128) fn run(@builtin(global_invocation_id) id:vec3<u32>){
 let i=id.x;if(i<arrayLength(&o)){o[i]=(l[i]+(${sign}.0)*r[i])*0.5;}}`,
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'run' },
    });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [...buffers, out].map((buffer, binding) => ({ binding, resource: { buffer } })),
    });
    const encoder = device.createCommandEncoder(),
      pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil(left.length / 128));
    pass.end();
    encoder.copyBufferToBuffer(out, 0, read, 0, size);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    return new Float32Array(read.getMappedRange()).slice();
  } finally {
    device.destroy();
  }
}
