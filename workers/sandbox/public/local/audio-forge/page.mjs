import { status } from '../theme.mjs';
const $ = (s) => document.querySelector(s),
  form = $('form'),
  run = $('form button'),
  play = $('#play'),
  canvas = $('canvas'),
  ctx = canvas.getContext('2d');
let worker,
  clip,
  source,
  context,
  version = 0;
function stop() {
  if (source) {
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
  }
  if (context) {
    void context.close();
    context = null;
  }
  play.textContent = 'Play at reduced volume';
}
function clear() {
  stop();
  clip = null;
  play.hidden = true;
  ctx.clearRect(0, 0, 960, 170);
}
function init() {
  version++;
  worker?.terminate();
  clear();
  run.disabled = true;
  worker = new Worker('./engine.mjs', { type: 'module' });
  worker.onerror = () => {
    status.textContent = 'Could not load the mastering engine. Press Reset to retry.';
    run.disabled = true;
  };
  worker.onmessage = ({ data }) => {
    run.disabled = false;
    if (data.ready) {
      status.textContent = 'Ready · 48 kHz · 30 s example';
      return;
    }
    if (data.error) {
      status.textContent = data.error;
      return;
    }
    clip = data.result;
    status.textContent =
      (clip[0].length / 48000).toFixed(2) +
      ' s mastered · ' +
      data.path +
      ' · ' +
      data.ms +
      ' ms · ' +
      (data.bytes / 1048576).toFixed(1) +
      ' MiB WASM memory';
    play.hidden = false;
    for (let i = 0; i < 320; i++) {
      let peak = 0;
      for (
        let j = Math.floor((i * clip[0].length) / 320);
        j < ((i + 1) * clip[0].length) / 320;
        j++
      )
        peak = Math.max(peak, Math.abs(clip[0][j]));
      ctx.fillStyle = i % 10 === 0 ? '#ba7448' : '#808ba0';
      ctx.fillRect(i * 3, 85 - peak * 84, 2, Math.max(1, 168 * peak));
    }
  };
}
function testTone() {
  return [220, 330].map((hz) =>
    Float32Array.from(
      { length: 1440000 },
      (_, i) =>
        0.2 * Math.sin((2 * Math.PI * hz * i) / 48000) * Math.sin((Math.PI * i) / 24000) ** 2,
    ),
  );
}
form.onreset = init;
run.onclick = async (e) => {
  e.preventDefault();
  const id = version;
  run.disabled = true;
  clear();
  status.textContent = 'Mastering on this device…';
  try {
    const file = $('input').files[0];
    let channels;
    if (file) {
      if (file.size > 16000000) throw Error('Choose a file up to 16 MB.');
      const decoded = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(
        await file.arrayBuffer(),
      );
      if (decoded.duration < 0.5 || decoded.duration > 30 || decoded.numberOfChannels > 2)
        throw Error('Choose a mono or stereo file between 0.5 and 30 seconds.');
      channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
        decoded.getChannelData(i).slice(),
      );
    } else channels = testTone();
    if (id === version)
      worker.postMessage(
        { channels, target: Number($('#target').value), stem: $('#stem').value },
        channels.map((c) => c.buffer),
      );
  } catch (err) {
    if (id === version) {
      status.textContent = err.message;
      run.disabled = false;
    }
  }
};
play.onclick = async () => {
  if (context) {
    stop();
    return;
  }
  const audio = (context = new AudioContext());
  play.textContent = 'Stop playback';
  try {
    await audio.resume();
    await audio.audioWorklet.addModule('./monitor.mjs');
    if (audio !== context) return;
    const buffer = audio.createBuffer(clip.length, clip[0].length, 48000);
    clip.forEach((ch, i) => buffer.copyToChannel(ch, i));
    source = audio.createBufferSource();
    source.buffer = buffer;
    source
      .connect(new AudioWorkletNode(audio, 'forge-monitor', { outputChannelCount: [2] }))
      .connect(audio.destination);
    source.onended = stop;
    source.start();
  } catch {
    if (context === audio) {
      stop();
      status.textContent = 'Playback unavailable. The audio remains on this device.';
    }
  }
};
window.addEventListener('pagehide', stop);
init();
