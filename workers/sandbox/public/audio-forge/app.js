import { interruptedTone, rememberTone, forgetTone } from './sample-job.js';
class UnsupportedLayout extends Error {}
// PCM16 WAV export. The DSP uses planar PCM while WAV interleaves channels.
/** @param {Float32Array} pcm @param {number} channels */
function wave(pcm, channels) {
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const header = new Uint8Array(buffer);
  const enc = new TextEncoder();
  header.set(enc.encode('RIFF'), 0);
  header.set(enc.encode('WAVEfmt '), 8);
  header.set(enc.encode('data'), 36);
  view.setUint32(4, buffer.byteLength - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, 48000, true);
  view.setUint32(28, 96000 * channels, true);
  view.setUint16(32, 2 * channels, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, pcm.length * 2, true);
  const frames = pcm.length / channels;
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < channels; c++) {
      const sample = pcm[c * frames + i] ?? 0;
      view.setInt16(
        44 + 2 * (i * channels + c),
        Math.round(Math.min(1, Math.max(-1, sample)) * 32767),
        true,
      );
    }
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}
async function readClip() {
  const file = document.querySelector('input')?.files?.[0];
  if (!file) {
    const frames = 48000 * 30;
    const pcm = Float32Array.from(
      { length: frames },
      (_, i) => 0.08 * Math.sin((i * 2 * Math.PI * 220) / 48000),
    );
    return { frames, channels: 1, pcm };
  }
  if (file.size > 12000000) throw Error('Clip too large');
  const data = new DataView(await file.arrayBuffer());
  const id = (/** @type {number} */ offset) => data.getUint32(offset, false);
  if (
    id(0) !== 0x52494646 ||
    id(8) !== 0x57415645 ||
    data.getUint32(4, true) !== data.byteLength - 8
  )
    throw Error('Expected WAV');
  let rate = 0,
    count = 0;
  for (let i = 12; i + 8 <= data.byteLength;) {
    const size = data.getUint32(i + 4, true);
    if (i + 8 + size > data.byteLength) break;
    if (id(i) === 0x666d7420) {
      if (size < 16 || rate || data.getUint16(i + 22, true) !== 16) break;
      const format = data.getUint16(i + 8, true);
      if (format === 0xfffe) {
        // WAVEFORMATEXTENSIBLE, 16 valid bits, KSDATAFORMAT_SUBTYPE_PCM.
        if (
          size < 40 ||
          data.getUint16(i + 24, true) !== 22 ||
          data.getUint16(i + 26, true) !== 16 ||
          id(i + 32) !== 0x01000000 ||
          id(i + 36) !== 0x00001000 ||
          id(i + 40) !== 0x800000aa ||
          id(i + 44) !== 0x00389b71
        )
          break;
      } else if (format !== 1) break;
      count = data.getUint16(i + 10, true);
      const layout = format === 0xfffe ? data.getUint32(i + 28, true) : 0;
      // Basic WAV exports represent only unspecified, front center or front left/right.
      // Each set bit names one speaker. An inconsistent count is a malformed header.
      if (!count || (layout && layout.toString(2).replaceAll('0', '').length !== count)) break;
      rate = data.getUint32(i + 12, true);
      if (
        data.getUint16(i + 20, true) !== count * 2 ||
        data.getUint32(i + 16, true) !== rate * count * 2
      )
        break;
      const supportedRate = [44100, 48000].includes(rate);
      if (count > 2 || (layout && layout !== (count === 1 ? 4 : 3)))
        throw new UnsupportedLayout(
          supportedRate
            ? 'Unsupported speaker layout.'
            : 'Unsupported speaker layout and sample rate.',
        );
      if (!supportedRate) break;
    } else if (id(i) === 0x64617461 && rate) {
      const length = size / (2 * count);
      if (!Number.isInteger(length) || length < rate / 2 || length > rate * 30) break;
      const frames = Math.round((length * 48000) / rate);
      const pcm = new Float32Array(frames * count);
      // Resample only after validating the declared PCM dimensions.
      const context = rate === 48000 ? null : new OfflineAudioContext(count, frames, 48000);
      // Hold the last sample through the final fractional output frame.
      const buffer = context?.createBuffer(count, length + 1, rate);
      for (let c = 0; c < count; c++) {
        const channel = buffer?.getChannelData(c) ?? pcm.subarray(c * frames, (c + 1) * frames);
        for (let j = 0; j < length; j++)
          channel[j] = data.getInt16(i + 8 + 2 * (j * count + c), true) / 32768;
        if (buffer) channel[length] = channel[length - 1] ?? 0;
      }
      if (context && buffer) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.start();
        const output = await context.startRendering();
        for (let c = 0; c < count; c++) pcm.set(output.getChannelData(c), c * frames);
      }
      return { pcm, frames, channels: count };
    }
    i += 8 + size + (size % 2);
  }
  throw Error('Unsupported WAV');
}
const button = document.querySelector('button');
const player = document.querySelector('audio');
const status = document.querySelector('output');
const save = document.querySelector('a');
const file = document.querySelector('input');
const target = document.querySelector('select');
if (button && status && player && save && file && target) {
  const clear = () => {
    player.pause();
    if (player.src) URL.revokeObjectURL(player.src);
    player.removeAttribute('src');
    save.removeAttribute('href');
    player.load();
    player.hidden = save.hidden = true;
    status.value = '';
  };
  let changed = false;
  void interruptedTone().then((value) => {
    if (!value || changed || file.files?.length) return;
    target.value = value;
    status.value = 'Test tone interrupted. Target restored. Choose Master audio to retry.';
  });
  file.onchange = target.onchange = () => {
    changed = true;
    clear();
    void forgetTone();
  };
  button.onclick = async () => {
    changed = true;
    clear();
    button.disabled = file.disabled = target.disabled = true;
    status.value = 'Processing on this device…';
    let worker;
    try {
      if (file.files?.length) await forgetTone();
      else await rememberTone(target.value);
      const clip = await readClip();
      const job = new Worker('./master.mjs', { type: 'module' });
      worker = job;
      const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Timeout')), 30000);
        job.onerror = () => {
          clearTimeout(timer);
          reject(Error('Cannot load processor'));
        };
        job.onmessage = (e) => {
          if (e.origin !== '' || e.source !== null || e.ports.length || e.target !== job) return;
          clearTimeout(timer);
          resolve(e.data);
        };
        job.postMessage({ ...clip, target: Number(target.value) }, [clip.pcm.buffer]);
      });
      if (!(result instanceof Float32Array) || result.length !== clip.channels * clip.frames)
        throw Error('No signal');
      save.href = player.src = wave(result, clip.channels);
      player.hidden = save.hidden = false;
      status.value =
        'Ready · ' + (clip.frames / 48000).toFixed(1) + ' s at ' + target.value + ' LUFS target';
    } catch (error) {
      status.value =
        error instanceof UnsupportedLayout
          ? error.message +
            ' Re-export 0.5–30 seconds as front-center mono or standard left/right stereo, 16-bit PCM WAV at 44.1 or 48 kHz.'
          : 'Unable to master this clip. Use a 0.5–30 second mono or stereo 16-bit PCM WAV at 44.1 or 48 kHz, or try the test tone.';
    } finally {
      worker?.terminate();
      await forgetTone();
      button.disabled = file.disabled = target.disabled = false;
    }
  };
}
export {};
