// Only public build identifiers are remembered. No user or interaction history.
export interface AtlasRecord {
  head: string;
  release: string;
  guides: string | null;
}
type Snapshot = Record<string, AtlasRecord>;
const key = 'the40thieves.atlas.v1';

function previousVisit(): Snapshot | undefined {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const values = Object.values(raw) as unknown[];
    if (
      !values.length ||
      !values.every(
        (item) =>
          item &&
          typeof item === 'object' &&
          'head' in item &&
          typeof item.head === 'string' &&
          'release' in item &&
          typeof item.release === 'string' &&
          'guides' in item &&
          (item.guides === null || typeof item.guides === 'string'),
      )
    )
      return;
    return raw as Snapshot;
  } catch {
    return;
  }
}

export function changesSince(
  last: AtlasRecord | undefined,
  current: AtlasRecord,
  hasBaseline: boolean,
) {
  if (!last) return hasBaseline ? ['New project'] : [];
  const labels: string[] = [];
  if (current.head !== last.head) labels.push('New commit');
  if (current.release && current.release !== last.release) labels.push('New release');
  if (last.guides !== null && current.guides && current.guides !== last.guides)
    labels.push('Docs updated');
  return labels;
}

export function markChanges(stage: HTMLElement, pins: HTMLAnchorElement[]) {
  const previous = previousVisit();
  const current: Snapshot = {};
  const options = stage.querySelectorAll('option[value]:not([value=""])');
  const links = stage.querySelectorAll('.mobile nav a');
  const segments = stage.querySelectorAll('.approach');
  pins.forEach((pin, i) => {
    const slug = pin.hash.slice('#note-'.length);
    const last = previous && Object.hasOwn(previous, slug) ? previous[slug] : undefined;
    const { head = '', release = '', guides } = pin.dataset;
    // A stale recovery build cannot establish a new docs baseline.
    const snapshot = { head, release, guides: guides ?? last?.guides ?? null };
    current[slug] = snapshot;
    const changes = changesSince(last, snapshot, Boolean(previous));
    if (!changes.length) return;
    const label = changes.join(' · ');
    pin.dataset.changes = label;
    if (changes.includes('New release')) pin.classList.add('released');
    if (changes.includes('New commit')) segments[i].classList.add('changed');
    const mark = pin.querySelector('small');
    if (mark) mark.textContent = label;
    options[i].textContent += ' · ' + label;
    links[i].append(' · ' + label);
  });
  try {
    localStorage.setItem(key, JSON.stringify(current));
  } catch {
    /* Private browsing can disable storage. */
  }
}
