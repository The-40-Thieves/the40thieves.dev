const input = document.querySelector('input');
const list = document.querySelector('ol');
const status = document.querySelector('output');
if (input && list && status) {
  const worker = new Worker('./indexer.mjs', { type: 'module' });
  let generation = 0;
  function search() {
    if (!input) return;
    worker.postMessage({ query: input.value, id: ++generation });
  }
  worker.onmessage = (event) => {
    if (
      event.origin !== '' ||
      event.source !== null ||
      event.ports.length ||
      event.target !== worker
    )
      return;
    const { data } = event;
    if (!data) return;
    if (data.ready) {
      input.disabled = false;
      search();
      return;
    }
    if (
      data.id !== generation ||
      !Number.isSafeInteger(data.count) ||
      !Array.isArray(data.paths) ||
      data.paths.length > 6 ||
      !data.paths.every((/** @type {unknown} */ path) => typeof path === 'string')
    )
      return;
    status.value = data.count
      ? 'Showing ' + String(data.paths.length) + ' of ' + String(data.count) + ' results'
      : 'No matching notes';
    list.replaceChildren();
    for (const path of data.paths) {
      const item = document.createElement('li');
      item.textContent = path;
      list.append(item);
    }
  };
  worker.onerror = () => {
    status.value = 'Search is unavailable. Reload to retry.';
  };
  input.addEventListener('input', search);
}
export {};
