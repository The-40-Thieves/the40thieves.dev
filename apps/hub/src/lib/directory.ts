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
// Pair each visit with its outgoing entry. A note can itself lead to another
// note, so its saved return point is only relevant when coming back from that visit.
interface AtlasReturn {
  visit: string;
  source: string;
  query: string;
  top: number;
  mobile: boolean;
}
type NavigationState = { atlasReturn?: AtlasReturn; atlasVisit?: string } | null;
let currentVisit = (history.state as NavigationState)?.atlasVisit;
let restoring = false;
// When history writes are blocked, track native trips in this document only.
// Entry keys distinguish separate visits to the same URL. Older browsers
// without those keys can still walk sequential notes by their fragments.
const nativeKey = () =>
  ('navigation' in window ? window.navigation.currentEntry?.key : null) ?? location.href;
type NativeTrip = { from: string; to: string; saved: AtlasReturn };
const trips: NativeTrip[] = [];
let cursor = 0;
// A URL can identify several visits on browsers without entry keys. Never
// silently select the first match. Include the initial entry at position 0.
function rejoin(key: string) {
  if (!trips.length) return;
  const positions = [trips[0].from, ...trips.map((trip) => trip.to)];
  const index = positions.indexOf(key);
  if (index < 0 || index !== positions.lastIndexOf(key)) {
    // The browser hasn't identified which copy was visited. Leave focus
    // with the native destination and start a fresh chain on the next click.
    trips.length = 0;
    cursor = 0;
    initialHash = location.hash;
    return;
  }
  cursor = index;
}
let initialHash = location.hash;
let pending: { from: string; url: string; saved: AtlasReturn } | undefined;
window.addEventListener('hashchange', (event) => {
  const key = nativeKey();
  const back = cursor ? trips.at(cursor - 1) : undefined;
  const forward = trips.at(cursor);
  const click = pending;
  pending = undefined;
  if (restoring) {
    restoring = false;
    return;
  }
  if (click?.url === event.newURL) {
    trips.splice(cursor, trips.length - cursor, { from: click.from, to: key, saved: click.saved });
    cursor++;
  } else if (back?.from === key && forward?.to === key) {
    rejoin(key);
  } else if (back && key === back.from && new URL(event.oldURL).hash === back.saved.source) {
    cursor--;
    restoreOrigin(back.saved);
    return;
  } else if (forward && key === forward.to && new URL(event.newURL).hash === forward.saved.source) {
    cursor++;
  } else if (trips.length) {
    // The browser history menu can skip several entries in either direction.
    // Rejoin at the destination so the next single Back restores its origin.
    rejoin(key);
  }
  revealNote();
});
window.addEventListener('popstate', (event) => {
  const state = event.state as NavigationState;
  const saved = state?.atlasReturn;
  const previous = currentVisit;
  currentVisit = state?.atlasVisit;
  restoring = !!saved && saved.visit === previous;
  if (saved && restoring) restoreOrigin(saved);
  // Traversing to another entry with the same hash emits no hashchange.
  if (!restoring && !pending && trips.length) {
    const key = nativeKey();
    const previousHash = cursor ? trips[cursor - 1].saved.source : initialHash;
    if (previousHash !== location.hash) return;
    rejoin(key);
    requestAnimationFrame(() => {
      if (nativeKey() === key) revealNote();
    });
  }
});

function restoreOrigin(saved: AtlasReturn) {
  const destination = location.href;
  // Browsers restore form values and scroll offsets after popstate.
  requestAnimationFrame(() => {
    if (location.href !== destination) return;
    filter.value = saved.query;
    update();
    const candidates = Array.from(document.querySelectorAll<HTMLAnchorElement>('.dawn nav a'));
    const origin = candidates.find(
      (link) => link.hash === saved.source && Boolean(link.closest('.mobile')) === saved.mobile,
    );
    // Closed details can still report layout boxes. Only a visible scene pin
    // can be focused directly. Otherwise reveal its named picker first.
    const visibleOrigin = candidates.find(
      (link) =>
        link.matches('.pin') && link.hash === saved.source && link.getClientRects().length > 0,
    );
    if (!visibleOrigin && saved.mobile && origin) {
      const menu = origin.closest('details');
      const panel = menu?.parentElement?.closest('details');
      if (menu && panel) {
        panel.open = true;
        menu.open = true;
        origin.focus({ preventScroll: true });
        origin.scrollIntoView({ block: 'center', behavior: 'instant' });
        return;
      }
    }
    const picker = document.querySelector('select.atlas-choice');
    const select = picker instanceof HTMLSelectElement ? picker : null;
    if (!visibleOrigin && select) {
      const panel = select.closest('details');
      if (panel) panel.open = true;
      select.value = saved.source.slice('#note-'.length);
      select.dispatchEvent(new Event('change'));
    }
    const target = visibleOrigin ?? select;
    target?.focus({ preventScroll: true });
    if (visibleOrigin && visibleOrigin === origin)
      window.scrollTo({ top: saved.top, behavior: 'instant' });
    else target?.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
}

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
    const visit = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const atlasReturn: AtlasReturn = {
      visit,
      source: link.hash,
      query: filter.value,
      top: window.scrollY,
      mobile: Boolean(link.closest('.mobile')),
    };
    try {
      history.replaceState({ ...(history.state as NavigationState), atlasReturn }, '');
      history.pushState({ atlasVisit: visit }, '', link.hash);
      currentVisit = visit;
    } catch {
      if (!cursor) initialHash = location.hash;
      pending = { from: nativeKey(), url: link.href, saved: atlasReturn };
      return;
    }
    event.preventDefault();
    revealNote();
  });
});
document.addEventListener('focusin', (event) => {
  const panel = document.querySelector<HTMLDetailsElement>('.legend details[open]');
  // WebKit focuses the enclosing main on pointer-down over a link.
  // Keep the disclosure mounted until the ensuing click reaches its target.
  if (
    panel &&
    event.target instanceof Node &&
    !panel.contains(event.target) &&
    !event.target.contains(panel)
  )
    panel.open = false;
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
