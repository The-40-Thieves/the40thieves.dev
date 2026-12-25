import { status } from '../theme.mjs';
const worker = new Worker('./indexer.mjs', { type: 'module' });
const field = document.querySelector('input'),
  list = document.querySelector('ol'),
  form = document.querySelector('form');
let summary = '';
const search = () => worker.postMessage(field.value);
worker.onerror = () => {
  status.textContent = 'Could not build the sample index. Reload to try again.';
};
worker.onmessage = ({ data }) => {
  if (data.ready) {
    summary = '200 notes indexed in ' + data.elapsed + ' ms. ';
    field.disabled = form.querySelector('button').disabled = false;
    search();
    return;
  }
  status.textContent =
    summary +
    (data.total
      ? 'Showing ' + data.hits.length + ' of ' + data.total + ' matches.'
      : 'No matches. Try “sunrise”.');
  list.replaceChildren(
    ...data.hits.map(({ path, chunk }) => {
      const li = document.createElement('li'),
        title = document.createElement('strong'),
        body = document.createElement('small');
      title.textContent = path;
      body.textContent = chunk.headings.join(' / ') + ' · ' + chunk.content;
      li.append(title, body);
      return li;
    }),
  );
};
form.querySelector('button').onclick = search;
field.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    search();
  }
};
for (const btn of document.querySelectorAll('[data-query]'))
  btn.onclick = () => {
    field.value = btn.dataset.query;
    search();
  };
