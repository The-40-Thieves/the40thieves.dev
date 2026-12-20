function required<T extends Element>(element: T | null): T {
  if (!element) throw new Error('Missing directory control');
  return element;
}
const directory = required(document.querySelector<HTMLElement>('.directory'));
const filter = required(document.querySelector<HTMLInputElement>('#repo-filter'));
const rows = Array.from(directory.querySelectorAll<HTMLElement>('[data-project]'));
const empty = required(document.querySelector<HTMLElement>('#no-results'));
const count = required(document.querySelector<HTMLOutputElement>('output[for="repo-filter"]'));
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[-_.]+/g, ' ')
    .trim();
const index = rows.map((row) =>
  normalize(
    (row.dataset.project ?? '') + ' ' + (row.querySelector('.project-link')?.textContent ?? ''),
  ),
);
function update() {
  const query = normalize(filter.value);
  let matches = 0;
  rows.forEach((row, i) => {
    row.hidden = !index[i].includes(query);
    if (!row.hidden) matches++;
  });
  empty.hidden = matches !== 0;
  count.textContent = String(matches) + (matches === 1 ? ' repository' : ' repositories');
}
required(document.querySelector<HTMLElement>('#filter-label')).hidden = false;
filter.addEventListener('input', update);
required(document.querySelector('#no-results button')).addEventListener('click', () => {
  filter.value = '';
  update();
  filter.focus();
});
window.addEventListener('pageshow', update);
update();

function revealNote() {
  if (!/^#note-[a-z0-9-]+$/.test(location.hash)) return;
  const note = document.getElementById(location.hash.slice(1));
  if (!(note instanceof HTMLDetailsElement)) return;
  filter.value = '';
  update();
  for (const panel of document.querySelectorAll<HTMLDetailsElement>('.legend details'))
    panel.open = false;
  note.open = true;
  const trigger = note.querySelector('summary');
  if (!trigger) return;
  trigger.focus({ preventScroll: true });
  trigger.scrollIntoView({ block: 'center' });
}
window.addEventListener('hashchange', revealNote);
window.addEventListener('pageshow', revealNote);
document.querySelectorAll<HTMLAnchorElement>('.dawn nav a').forEach((link) => {
  link.addEventListener('click', () => {
    if (location.hash === link.hash) revealNote();
  });
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const panel = document.querySelector<HTMLDetailsElement>('.legend details[open]');
  if (panel) {
    panel.open = false;
    panel.querySelector('summary')?.focus();
  }
});
document.addEventListener('click', (event) => {
  if (event.target instanceof Element && !event.target.closest('.legend')) {
    const panel = document.querySelector<HTMLDetailsElement>('.legend details[open]');
    if (panel) panel.open = false;
  }
});
export { rows };
