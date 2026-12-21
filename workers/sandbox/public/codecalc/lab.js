import './register.js';
import { HUB } from '../contract/v1.js';

const runtimes = new Map([
  [
    'python',
    {
      name: 'Python · Pyodide',
      size: '6.5 MB',
      example:
        '# Sum the first 40 squares\ntotal = 0\nfor n in range(1, 41):\n    total += n**2\nprint(total)',
    },
  ],
  [
    'r',
    {
      name: 'R · webR',
      size: '37.8 MB',
      example: '# Describe a sample\nx <- c(12, 18, 26, 40, 64)\nsummary(x)',
    },
  ],
  [
    'wasm',
    {
      name: 'WebAssembly · WAT',
      size: '1.7 MB',
      example:
        ';; Export run with no arguments\n(module\n  (func (export "run") (result i32)\n    i32.const 8\n    i32.const 5\n    i32.mul))',
    },
  ],
]);
const drafts = new Map();
const memory = Number('deviceMemory' in navigator ? navigator.deviceMemory : 0);
const tier = memory > 0 && memory < 2 ? 'lite' : memory >= 8 ? 'full' : 'standard';
const capable =
  typeof WebAssembly === 'object' &&
  'serviceWorker' in navigator &&
  'DecompressionStream' in window &&
  !!crypto.subtle;
let mode = '';
/** @param {string} id */
function el(id) {
  return /** @type {HTMLElement} */ (document.getElementById(id));
}
const source = /** @type {HTMLTextAreaElement} */ (el('source'));
const dialog = /** @type {HTMLDialogElement} */ (document.querySelector('dialog'));
const link = /** @type {HTMLInputElement} */ (el('link'));
const tabs = document.querySelectorAll('button[data-mode]');
const key = () => 'codecalc:script:' + mode;
const notice = el('notice');
const status = el('status');
const result = el('result');
const storage = el('storage');
/** @type {Worker | undefined} */
let runner;
/** @type {MessagePort | undefined} */
let port;
let generation = 0;
let busy = false;
let timer = 0;
let started = 0;

function numbers() {
  el('lines').textContent = source.value
    .split('\n')
    .map((_, i) => String(i + 1))
    .join('\n');
  el('lines').scrollTop = source.scrollTop;
}
source.addEventListener('input', numbers);
source.addEventListener('scroll', () => {
  el('lines').scrollTop = source.scrollTop;
});
/** @param {boolean} value */
function running(value) {
  busy = value;
  el('run').hidden = value;
  el('stop').hidden = !value;
  source.readOnly = value;
  result.setAttribute('aria-busy', String(value));
  if (!value) clearTimeout(timer);
}
/** @param {string} [reason] */
function reset(reason = 'Ready') {
  generation++;
  port?.close();
  port = undefined;
  runner?.terminate();
  runner = undefined;
  running(false);
  status.textContent = reason;
}
/** @param {string} next */
function choose(next) {
  if (mode === next) return;
  if (mode && mode !== 'bits') drafts.set(mode, source.value);
  reset();
  mode = next;
  notice.textContent = '';
  tabs.forEach((tab) =>
    tab.setAttribute('aria-pressed', String(tab.getAttribute('data-mode') === mode)),
  );
  el('register').hidden = mode !== 'bits';
  el('lab').hidden = mode === 'bits';
  const runtime = runtimes.get(mode);
  if (!runtime) return;
  el('engine').textContent = runtime.name;
  source.value = drafts.get(mode) ?? runtime.example;
  numbers();
  result.textContent = 'Run your code to see the result.';
  storage.textContent =
    runtime.size +
    ' on first run · ' +
    (tier === 'lite' ? 'Low memory. Large scripts may stop.' : 'Runs on this device.');
  if (!capable) {
    storage.textContent =
      'This browser needs WebAssembly, service workers and gzip support. The 16-bit calculator works without them.';
    el('run').setAttribute('disabled', '');
  }
  try {
    el('restore').hidden = localStorage.getItem(key()) === null;
  } catch {
    el('restore').hidden = true;
  }
}
tabs.forEach((tab) =>
  tab.addEventListener('click', () => choose(tab.getAttribute('data-mode') ?? 'bits')),
);

async function connect() {
  if (!navigator.serviceWorker.controller) {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
  }
}
/** @param {string} message */
function fail(message) {
  reset('Stopped');
  result.textContent = message;
}
function execute() {
  started = performance.now();
  status.textContent = 'Running…';
  clearTimeout(timer);
  timer = setTimeout(() => fail('Time limit reached. Try a smaller calculation.'), 15000);
  port?.postMessage(source.value);
}
async function run() {
  if (!capable || busy || !runtimes.has(mode)) return;
  if (!source.value.trim()) {
    notice.textContent = 'Enter some code first.';
    return;
  }
  notice.textContent = '';
  result.textContent = '';
  running(true);
  if (port) {
    execute();
    return;
  }
  const token = ++generation;
  const current = mode;
  status.textContent = 'Preparing runtime…';
  timer = setTimeout(() => fail('Setup timed out. Check your connection and try again.'), 120000);
  try {
    await connect();
    if (token !== generation) return;
    const response = await fetch('./runtime/' + current + '/prepare');
    if (!response.ok)
      throw new Error(
        response.status === 503
          ? await response.text()
          : 'Reload the playground to finish updating.',
      );
    const info = await response.json();
    if (token !== generation) return;
    storage.textContent = info.saved
      ? 'Runtime saved for offline use.'
      : 'Running in memory. Offline storage unavailable.';
    status.textContent = 'Starting…';
    const instance = new Worker('./runner.js');
    runner = instance;
    const channel = new MessageChannel();
    port = channel.port1;
    instance.onerror = () => {
      if (token === generation) fail('This runtime could not start. Reset and try again.');
    };
    port.onmessage = (event) => {
      // Private MessagePorts have an empty origin and no Window source.
      if (
        token !== generation ||
        event.target !== port ||
        !event.isTrusted ||
        event.origin !== '' ||
        event.source !== null ||
        event.ports.length
      )
        return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'ready') {
        execute();
        return;
      }
      if (typeof data.text !== 'string') return;
      if (data.type === 'failed') {
        fail(data.text);
        return;
      }
      if (data.type !== 'error' && data.type !== 'result') return;
      running(false);
      status.textContent =
        data.type === 'error' ? 'Error' : Math.round(performance.now() - started) + ' ms';
      result.textContent = data.text;
      if (tier === 'lite') reset(status.textContent);
    };
    instance.postMessage(current, [channel.port2]);
  } catch (error) {
    if (token === generation) fail(error instanceof Error ? error.message : 'Runtime unavailable.');
  }
}
el('run').addEventListener('click', run);
source.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    void run();
  }
});
el('stop').addEventListener('click', () =>
  fail('Execution stopped. Run to start a fresh session.'),
);
el('example').addEventListener('click', () => {
  reset();
  source.value = runtimes.get(mode)?.example ?? '';
  numbers();
  result.textContent = '';
  notice.textContent = '';
});
el('save').addEventListener('click', () => {
  try {
    localStorage.setItem(key(), source.value);
    el('restore').hidden = false;
    notice.textContent = 'Script saved on this device.';
  } catch {
    notice.textContent = 'Local storage is unavailable.';
  }
});
el('restore').addEventListener('click', () => {
  try {
    const saved = localStorage.getItem(key());
    if (saved === null) return;
    reset();
    source.value = saved;
    numbers();
    result.textContent = '';
    notice.textContent = 'Saved script restored.';
  } catch {
    notice.textContent = 'Cannot access this device’s storage.';
  }
});
el('forget').addEventListener('click', () => {
  try {
    localStorage.removeItem(key());
    el('restore').hidden = true;
    notice.textContent = 'Saved script removed.';
  } catch {
    notice.textContent = 'Could not remove the saved script.';
  }
});
el('clear').addEventListener('click', () => {
  reset();
  const controller = navigator.serviceWorker?.controller;
  if (!controller) {
    storage.textContent = 'Offline storage is unavailable.';
    return;
  }
  const channel = new MessageChannel();
  storage.textContent = 'Removing offline runtimes…';
  channel.port1.onmessage = (event) => {
    if (
      event.target !== channel.port1 ||
      !event.isTrusted ||
      event.origin !== '' ||
      event.source !== null ||
      event.ports.length
    )
      return;
    storage.textContent =
      event.data === true ? 'Offline runtimes removed.' : 'Could not clear offline storage.';
    channel.port1.close();
  };
  controller.postMessage('remove-runtimes', [channel.port2]);
});

el('share').addEventListener('click', () => {
  if (!source.value.trim()) {
    notice.textContent = 'Enter some code to share.';
    return;
  }
  // Normalize lone surrogates even on browsers without String.toWellFormed.
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
    new TextEncoder().encode(source.value),
  );
  const hash = '#v1/' + mode + '/' + encodeURIComponent(text);
  if (hash.length > 24000) {
    notice.textContent = 'This script is too long for a link.';
    return;
  }
  link.value = location.origin + '/codecalc/' + hash;
  el('copy').textContent = 'Copy link';
  dialog.showModal();
  link.select();
});
el('close').addEventListener('click', () => dialog.close());
el('copy').addEventListener('click', async () => {
  link.select();
  try {
    await navigator.clipboard.writeText(link.value);
    el('copy').textContent = 'Copied';
  } catch {
    el('copy').textContent = 'Select and copy the link';
  }
});

function openLink() {
  const hash = location.hash;
  if (!hash) return;
  try {
    if (hash.length > 24000) throw new Error();
    const [, lang, encoded] = /^#v1\/(python|wasm|r)\/([^/]*)$/.exec(hash) ?? [];
    if (!lang || !encoded) throw new Error();
    const code = decodeURIComponent(encoded);
    if (code.length > source.maxLength) throw new Error();
    choose(lang);
    reset();
    source.value = code;
    numbers();
    result.textContent = '';
    notice.textContent =
      'Shared code · Review before running. It can access local runtime storage.';
  } catch {
    notice.textContent = 'Invalid session link. Check the full address.';
  }
}
choose(!capable ? 'bits' : tier === 'lite' ? 'wasm' : 'python');
openLink();
window.addEventListener('hashchange', openLink);
if (parent !== window) {
  // The embed cannot open external sites. Keep the license links in standalone mode.
  document.querySelectorAll('details a').forEach((a) => a.replaceWith(a.textContent ?? ''));
  parent.postMessage('v1:ready', HUB);
} else
  document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark';
if (capable)
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
    storage.textContent = 'Offline setup blocked. Open CodeCalc separately to run code.';
  });
