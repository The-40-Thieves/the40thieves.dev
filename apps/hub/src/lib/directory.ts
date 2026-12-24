import { projectTasks } from '@the40thieves/manifest/project-lookup';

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
    [
      row.dataset.project,
      row.querySelector('.project-link')?.textContent,
      ...projectTasks(row.dataset.project ?? ''),
    ].join(' '),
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
  count.textContent = count.classList.contains('project-count')
    ? '(' + (query ? String(matches) + ' of ' : '') + String(rows.length) + ')'
    : String(matches) + (matches === 1 ? ' repository' : ' repositories');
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
  if (note.closest('[data-project]')?.hasAttribute('hidden')) {
    filter.value = '';
    update();
  }
  for (const panel of document.querySelectorAll<HTMLDetailsElement>('.legend details'))
    panel.open = false;
  note.open = true;
  const trigger = note.querySelector('summary');
  if (!trigger) return;
  trigger.focus({ preventScroll: true });
  trigger.scrollIntoView({ block: 'center' });
}
// Native fragment navigation creates the note entry. Remember the route back on
// the outgoing entry, including searches which don't match the chosen note.
interface AtlasReturn {
  source: string;
  query: string;
  top: number;
  mobile: boolean;
}
type NavigationState = { atlasReturn?: AtlasReturn } | null;
window.addEventListener('hashchange', () => {
  if (!(history.state as NavigationState)?.atlasReturn) revealNote();
});
window.addEventListener('popstate', (event) => {
  const saved = (event.state as NavigationState)?.atlasReturn;
  if (!saved) return;
  // Browsers restore form values and scroll offsets after popstate.
  requestAnimationFrame(() => {
    filter.value = saved.query;
    update();
    const candidates = Array.from(document.querySelectorAll<HTMLAnchorElement>('.dawn nav a'));
    const origin = candidates.find(
      (link) => link.hash === saved.source && Boolean(link.closest('.mobile')) === saved.mobile,
    );
    const menu = origin?.closest('details');
    if (menu) menu.open = true;
    const target = origin?.getClientRects().length
      ? origin
      : document.querySelector<HTMLElement>('.atlas-choice');
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: saved.top, behavior: 'instant' });
  });
});

window.addEventListener('pageshow', revealNote);
document.querySelectorAll<HTMLAnchorElement>('.dawn nav a').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    if (location.hash === link.hash) {
      event.preventDefault();
      revealNote();
      return;
    }
    const atlasReturn: AtlasReturn = {
      source: link.hash,
      query: filter.value,
      top: window.scrollY,
      mobile: Boolean(link.closest('.mobile')),
    };
    history.replaceState({ ...(history.state as NavigationState), atlasReturn }, '');
  });
});
document.addEventListener('focusin', (event) => {
  const panel = document.querySelector<HTMLDetailsElement>('.legend details[open]');
  if (panel && event.target instanceof Node && !panel.contains(event.target)) panel.open = false;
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
