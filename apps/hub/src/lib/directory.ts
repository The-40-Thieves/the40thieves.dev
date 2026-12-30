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
const filterLabel = required(document.querySelector<HTMLElement>('#filter-label'));
filterLabel.removeAttribute('inert');
filterLabel.hidden = false;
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
// Record each native link separately. A detour through #projects or a history
// menu jump changes the active entry without deleting earlier return points.
type NativeTrip = { from: string; saved: AtlasReturn };
// Store visits in order, including skip links before the first note.
// Only a fresh link discards the entries ahead of its origin.
type NativeEntry = { key: string; trip?: NativeTrip; directoryTop?: number };
const trips: NativeEntry[] = [];
let cursor = -1;
function recordLink(from: string, to: string, trip?: NativeTrip, directoryTop?: number) {
  if (trips[cursor]?.key !== from) {
    trips.length = 0;
    trips.push({ key: from });
  } else trips.length = cursor + 1;
  trips.push({ key: to, trip, directoryTop });
  if (trips.length > 64) trips.shift();
  cursor = trips.length - 1;
}
function locate(key: string) {
  const first = trips.findIndex((entry) => entry.key === key);
  if (first < 0) return -1;
  // Without browser keys, repeated URLs cannot identify a saved filter
  // or even distinguish Forward from Back. Respect the native destination.
  if (trips.some((entry, i) => i > first && entry.key === key)) return -1;
  return first;
}
let pending:
  { event: MouseEvent; url: string; trip?: NativeTrip; directoryTop?: number } | undefined;
document.addEventListener('click', (event) => {
  if (
    pending?.event === event ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.target instanceof Element)
  )
    return;
  const anchor = event.target.closest('a');
  if (!(anchor instanceof HTMLAnchorElement) || anchor.target || anchor.hasAttribute('download'))
    return;
  if (anchor.href === location.href && anchor.hash === '#projects' && directory.id === 'projects') {
    // A repeated skip has no hashchange. Arrive immediately and let the
    // native anchor action handle the keyboard focus starting point.
    directory.scrollIntoView({ block: 'start', behavior: 'instant' });
    return;
  }
  if (
    anchor.hash &&
    anchor.origin === location.origin &&
    anchor.pathname === location.pathname &&
    anchor.search === location.search &&
    anchor.hash !== location.hash
  )
    pending = {
      event,
      url: anchor.href,
      directoryTop: location.hash === '#projects' ? window.scrollY : undefined,
    };
});
const position = () => ({ key: nativeKey(), url: location.href });
let active = position();
// A native link can commit and be traversed back before its hashchange runs.
// Capture the entry while its key is current, including the outgoing offset.
function recordPendingLink() {
  if (!pending || pending.event.defaultPrevented || pending.url !== location.href) return false;
  const { trip, directoryTop } = pending;
  pending = undefined;
  const from = trip?.from ?? active.key;
  active = position();
  recordLink(from, active.key, trip, directoryTop);
  return true;
}
let linkedKey: string | undefined;
// Let the browser restore the saved offset immediately. A smooth Back to
// Home can keep running after Forward and pull #projects out of view.
if (document.querySelector('.skip-points') && window.navigation instanceof EventTarget) {
  let frame = 0;
  window.navigation.addEventListener('navigate', (event) => {
    if (event.navigationType !== 'traverse' || !event.destination.sameDocument) return;
    const destination = new URL(event.destination.url);
    if (
      location.pathname !== '/' ||
      destination.pathname !== '/' ||
      destination.search !== location.search
    )
      return;
    if (!(
      (location.hash === '#projects' && !destination.hash) ||
      (!location.hash && destination.hash === '#projects')
    ))
      return;
    const root = document.documentElement;
    root.setAttribute('data-directory-history', '');
    cancelAnimationFrame(frame);
    // Keep the override through the first paint, including rapid reversals.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => root.removeAttribute('data-directory-history'));
    });
  });
}
window.addEventListener('hashchange', (event) => {
  if (event.newURL !== location.href) {
    if (pending?.url === event.newURL) pending = undefined;
    if (linkedKey !== nativeKey()) linkedKey = undefined;
    return;
  }
  const previous = active;
  const before = cursor;
  // Also support browsers that only report hashchange for a new anchor.
  const fresh = recordPendingLink() || linkedKey === nativeKey();
  linkedKey = undefined;
  pending = undefined;
  if (!fresh) {
    active = position();
    cursor = locate(active.key);
  }
  if (restoring) {
    restoring = false;
    return;
  }
  const back = before > 0 ? trips[before] : undefined;
  if (
    !fresh &&
    cursor >= 0 &&
    before === cursor + 1 &&
    previous.url === event.oldURL &&
    back?.key === previous.key
  ) {
    if (back.trip?.from === active.key) {
      restoreOrigin(back.trip.saved);
      return;
    }
    // Chromium can replay the fragment instead of a saved zero offset.
    // Only restore the position captured by this specific outgoing link.
    const top = back.directoryTop;
    if (top !== undefined && location.hash === '#projects') {
      // A later Forward may leave from a different position. This override
      // belongs to the original click, never to a subsequent traversal.
      delete back.directoryTop;
      const key = active.key;
      requestAnimationFrame(() => {
        if (nativeKey() === key) window.scrollTo({ top, behavior: 'instant' });
      });
      return;
    }
  }
  // Finish a new skip before Back can capture a half-scrolled entry. Let the
  // browser restore deliberate positions on subsequent history traversals.
  if (fresh && location.hash === '#projects' && directory.id === 'projects')
    directory.scrollIntoView({ block: 'start', behavior: 'instant' });
  revealNote();
});
window.addEventListener('popstate', (event) => {
  // A traversal away from an unreported click supersedes it. Forward
  // must never consume the abandoned click as a new directory skip.
  if (pending && (pending.event.defaultPrevented || pending.url !== location.href))
    pending = undefined;
  const state = event.state as NavigationState;
  const saved = state?.atlasReturn;
  const previous = currentVisit;
  currentVisit = state?.atlasVisit;
  restoring = !!saved && saved.visit === previous;
  if (saved && restoring) restoreOrigin(saved);
  linkedKey = recordPendingLink() ? active.key : undefined;
  if (linkedKey) {
    restoring = false;
    return;
  }
  // Traversing to another entry with the same hash emits no hashchange.
  if (active.url === location.href) {
    active = position();
    restoring = false;
    if (trips.length && !pending) {
      cursor = locate(active.key);
      const key = active.key;
      requestAnimationFrame(() => {
        if (nativeKey() === key) revealNote();
      });
    }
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
    if (visibleOrigin && visibleOrigin === origin) {
      window.scrollTo({ top: saved.top, behavior: 'instant' });
      // Focus used preventScroll. The saved offset can leave the pin offscreen.
      const bounds = visibleOrigin.getBoundingClientRect();
      // The visible point is centered inside a larger pointer target.
      const center = bounds.top + bounds.height / 2;
      const header = document.querySelector('.masthead')?.getBoundingClientRect().bottom ?? 0;
      if (center < header || center >= innerHeight)
        visibleOrigin.scrollIntoView({ block: 'center', behavior: 'instant' });
    } else target?.scrollIntoView({ block: 'center', behavior: 'instant' });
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
      active = position();
    } catch {
      pending = { event, url: link.href, trip: { from: nativeKey(), saved: atlasReturn } };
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
