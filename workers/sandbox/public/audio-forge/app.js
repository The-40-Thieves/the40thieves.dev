import { interruptedTone, rememberTone, forgetTone } from './sample-job.js';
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
  const decoded = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(
    await file.arrayBuffer(),
  );
  const { length: frames, numberOfChannels: channels } = decoded;
  if (channels > 2 || frames < 24000 || frames > 1440000) throw Error('Unsupported dimensions');
  const pcm = new Float32Array(frames * channels);
  for (let i = 0; i < channels; i++) pcm.set(decoded.getChannelData(i), i * frames);
  return { pcm, frames, channels };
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
      await forgetTone();
      if (!file.files?.length) await rememberTone(target.value);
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
    } catch {
      status.value =
        'Unable to master this clip. Use a 0.5–30 second mono or stereo file under 12 MB, or try the test tone.';
    } finally {
      worker?.terminate();
      await forgetTone();
      button.disabled = file.disabled = target.disabled = false;
    }
  };
}
export {};
