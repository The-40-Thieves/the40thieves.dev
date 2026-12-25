// Fixed headroom on preview playback. No allocation or messaging in process().
class Monitor extends AudioWorkletProcessor {
  process(inputs, outputs) {
    const input = inputs[0],
      output = outputs[0];
    for (let channel = 0; channel < output.length; channel++) {
      const samples = input[channel] ?? input[0];
      if (samples) for (let i = 0; i < samples.length; i++) output[channel][i] = samples[i] * 0.25;
    }
    return true;
  }
}
registerProcessor('forge-monitor', Monitor);
