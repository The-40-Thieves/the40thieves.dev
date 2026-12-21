// One replaceable Worker per active language. The parent terminates this worker
// (and any nested webR worker) on Stop, timeout or language change.
const worker = /** @type {DedicatedWorkerGlobalScope} */ (self);
let output = '';
/** @param {unknown} value */
function write(value) {
  if (output.length < 16000) output += (String(value) + '\n').slice(0, 16000 - output.length);
}

/** @param {string} id */
async function load(id) {
  const base = new URL('./runtime/' + id + '/', location.href).href;
  if (id === 'python') {
    const { loadPyodide } = await import(base + 'pyodide.mjs');
    const py = await loadPyodide({
      indexURL: base,
      stdout: write,
      stderr: write,
      stdin: () => null,
    });
    return async (/** @type {string} */ source) => {
      const result = await py.runPythonAsync(source);
      try {
        if (result !== undefined && result !== null) write(result);
      } finally {
        result?.destroy?.();
      }
    };
  }
  if (id === 'r') {
    const { WebR, ChannelType } = await import(base + 'webr.js');
    const r = new WebR({ baseUrl: base, channelType: ChannelType.PostMessage, interactive: false });
    await r.init();
    return async (/** @type {string} */ source) => {
      const shelter = await new r.Shelter();
      try {
        const result = await shelter.captureR(source, {
          withAutoprint: true,
          captureGraphics: false,
        });
        for (const entry of result.output) {
          if (typeof entry.data === 'string') write(entry.data);
          else if (entry.type === 'warning' || entry.type === 'message')
            write(await entry.data.toString());
        }
      } finally {
        await shelter.purge();
      }
    };
  }
  if (id !== 'wasm') throw new Error('Unknown language');
  importScripts(base + 'index.js');
  const wabt = await /** @type {typeof self & {WabtModule:()=>Promise<any>}} */ (self).WabtModule();
  return async (/** @type {string} */ source) => {
    const parsed = wabt.parseWat('main.wat', source);
    try {
      parsed.resolveNames();
      parsed.validate();
      const binary = /** @type {Uint8Array<ArrayBuffer>} */ (parsed.toBinary({}).buffer);
      const { instance } = await WebAssembly.instantiate(binary, {});
      const run = instance.exports.run;
      if (typeof run !== 'function' || run.length !== 0)
        throw new Error('Export a function named run with no parameters.');
      const value = run();
      if (value !== undefined) write(value);
    } finally {
      parsed.destroy();
    }
  };
}

// The UI transfers its own private port. Interpreter output cannot supply UI commands.
worker.onmessage = async (/** @type {MessageEvent} */ event) => {
  // Dedicated workers and their transferred ports receive no Window origin.
  if (
    !event.isTrusted ||
    event.origin !== '' ||
    event.source !== null ||
    event.ports.length !== 1 ||
    !['python', 'r', 'wasm'].includes(event.data)
  )
    return;
  const port = event.ports[0];
  if (!port) return;
  worker.onmessage = null;
  try {
    const execute = await load(event.data);
    // Each interpreter owns one stdout callback. Serialize the entire run,
    // including validation and delivery, even if a client sends a burst.
    let next = Promise.resolve();
    port.onmessage = (message) => {
      if (
        !message.isTrusted ||
        message.origin !== '' ||
        message.source !== null ||
        message.target !== port ||
        message.ports.length
      )
        return;
      const source =
        typeof message.data === 'string' && message.data.length <= 16384 ? message.data : null;
      next = next.then(async () => {
        if (source === null) {
          port.postMessage({ type: 'error', text: 'Send text with at most 16,384 characters.' });
          return;
        }
        output = '';
        try {
          await execute(source);
          port.postMessage({
            type: 'result',
            text: output.trimEnd() || 'Finished with no output.',
          });
        } catch (err) {
          port.postMessage({ type: 'error', text: (output + String(err)).slice(-16000) });
        }
      });
    };
    port.postMessage({ type: 'ready' });
  } catch (err) {
    port.postMessage({ type: 'failed', text: String(err).slice(0, 600) });
  }
};
