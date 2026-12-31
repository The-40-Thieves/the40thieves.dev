import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { Icon } from './ui/Icon';
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  Copy01Icon,
  Download02Icon,
  FileCodeIcon,
  FilterHorizontalIcon,
  Globe02Icon,
  Layers01Icon,
  Link01Icon,
  Search01Icon,
  TerminalIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons';
import {
  clients,
  directory,
  buildable,
  localStackSchema,
  type AtlasId,
  configuration,
  installLink,
  linkId,
  needsSetup,
  servers,
  stackSchema,
  type Client,
  type ServerId,
  type Stack,
} from '../lib/stack';
import type { AtlasRow } from '../lib/tool-atlas';
import { projectGlyph } from '../lib/project-glyph';
import { AtlasHorizon, StackPlate } from './AtlasHorizon';

function Glyph({ id }: { id: AtlasId }) {
  return (
    <span className="ta-mark" data-icon={id}>
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={projectGlyph(id)} />
      </svg>
    </span>
  );
}

function DirectoryRow({
  row,
  index,
  point,
  ready,
  selected,
  toggle,
  query,
  client,
}: {
  row: AtlasRow | undefined;
  index: number;
  point: (id?: AtlasId) => void;
  ready: boolean;
  selected: boolean;
  toggle: () => void;
  query: string;
  client: Client;
}) {
  const [manual, setExpanded] = useState<boolean>();
  const expanded = manual ?? Boolean(query);
  const [limit, setLimit] = useState(12);
  if (!row) return null;
  const { id, tools, docs } = row;
  const server = directory[id];
  const install = buildable(id) ? installLink(id, client) : undefined;
  const http = 'config' in server && 'url' in server.config;
  return (
    <li
      className="ta-row"
      tabIndex={-1}
      data-selected={selected}
      onMouseEnter={() => {
        point(id);
      }}
      onMouseLeave={() => {
        point();
      }}
      onFocus={() => {
        point(id);
      }}
      onBlur={() => {
        point();
      }}
    >
      <div className="ta-summary">
        <button
          type="button"
          className="ta-info"
          id={ready ? 'server-' + id : undefined}
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
            setLimit(12);
          }}
        >
          {/* This is the permanent station on the globe, not a search result rank. */}
          <span aria-hidden="true" className="ta-index">
            {String(index + 1).padStart(2, '0')}
          </span>
          <Glyph id={id} />
          <span className="ta-label">
            <strong>
              {server.name}
              <Icon icon={ArrowDown01Icon} size={18} />
            </strong>
            <span>{server.summary}</span>
          </span>
          <span className="ta-count">
            {tools.length} {tools.length === 1 ? 'tool' : 'tools'}
          </span>
        </button>
        {buildable(id) ? (
          <button
            className="ta-add"
            type="button"
            aria-label={
              (selected ? 'Remove ' : 'Add ') +
              server.name +
              (selected ? ' from stack' : ' to stack')
            }
            aria-pressed={selected}
            onClick={toggle}
          >
            <Icon icon={selected ? Tick02Icon : Add01Icon} size={22} />
          </button>
        ) : (
          <a className="ta-add" href={docs} aria-label={'Setup guide for ' + server.name}>
            <Icon icon={ArrowUpRight01Icon} size={22} />
          </a>
        )}
      </div>
      {expanded && (
        <div className="ta-extra" tabIndex={-1}>
          <p className="ta-note">
            <Icon icon={http ? Globe02Icon : TerminalIcon} /> {http ? 'HTTP' : 'stdio'} ·{' '}
            {server.note}
          </p>
          {row.verified > 0 && (
            <p className="ta-note">{row.verified} references match the last verified deployment.</p>
          )}
          <div className="ta-tools">
            {tools.slice(0, limit).map((t) =>
              t.href ? (
                <span className="ta-anchor" tabIndex={-1} key={t.name}>
                  <a href={t.href} title={t.summary}>
                    {t.name}
                    <Icon icon={ArrowUpRight01Icon} size={14} />
                  </a>
                </span>
              ) : (
                <span tabIndex={-1} key={t.name} title={t.summary}>
                  {t.name}
                </span>
              ),
            )}
          </div>
          <div className="ta-more">
            {tools.length > limit && (
              <span className="ta-anchor" tabIndex={-1}>
                <button
                  onClick={() => {
                    setLimit(limit + 36);
                  }}
                >
                  Show more ({tools.length - limit})
                </button>
              </span>
            )}
            <span className="ta-anchor" tabIndex={-1}>
              <a href={'/' + id + '/'}>
                Project <Icon icon={ArrowUpRight01Icon} />
              </a>
            </span>
            <span className="ta-anchor" tabIndex={-1}>
              <a href={docs}>
                {docs.startsWith('https://github.com/') ? 'Source' : 'Docs'}{' '}
                <Icon icon={ArrowUpRight01Icon} />
              </a>
            </span>
            {install && (
              <span className="ta-anchor" tabIndex={-1}>
                <a href={install}>
                  Install in {clients[client].label} <Icon icon={ArrowUpRight01Icon} />
                </a>
              </span>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function Preview({ config }: { config: string }) {
  return (
    <pre tabIndex={0} aria-label="Configuration preview">
      <code>
        {config.split('\n').map((line, i) => (
          <span className="ta-code-line" key={i}>
            <span aria-hidden="true">{i + 1}</span>
            {line.split(/("[^"]*")/g).map((part, k, parts) =>
              k % 2 === 0 ? (
                part
              ) : (
                <span key={k} className={parts[k + 1]?.startsWith(':') ? 'ta-key' : 'ta-value'}>
                  {part}
                </span>
              ),
            )}
          </span>
        ))}
      </code>
    </pre>
  );
}

const cache = 'the40thieves.stack.v1';
function fragmentParams(hash: string) {
  return new URLSearchParams(hash.slice(1));
}
// Keep timeouts distinct from navigation cancellation, including in Safari without AbortSignal.any.
async function stackJSON(url: string, signal: AbortSignal, init?: RequestInit): Promise<unknown> {
  const request = new AbortController();
  const stop = () => {
    request.abort();
  };
  if (signal.aborted) stop();
  signal.addEventListener('abort', stop, { once: true });
  const timeout = window.setTimeout(stop, 12000);
  try {
    const response = await fetch(url, { ...init, signal: request.signal });
    if (!response.ok) {
      stop();
      throw Error();
    }
    const data: unknown = await response.json();
    return data;
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', stop);
  }
}
function historyFocusTarget(builder: HTMLElement) {
  const main = document.getElementById('main-content');
  if (location.hash === '#builder') return builder;
  if (location.hash === '#server-directory') return document.getElementById('server-directory');
  if (!main || window.scrollY <= 0) return main;
  // A hashless entry can restore a scrolled directory. Exclude controls behind sticky UI.
  const masthead = document.querySelector('.masthead')?.getBoundingClientRect();
  const dock = main.querySelector('.ta-dock')?.getBoundingClientRect();
  function visible(control: HTMLElement) {
    const rect = control.getBoundingClientRect();
    const gap = 6; // Match the focus ring clearance in atlas-intent.js.
    if (
      !rect.width ||
      !rect.height ||
      rect.top < Math.max(0, masthead?.bottom ?? 0) + gap ||
      rect.bottom + gap > window.innerHeight
    )
      return false;
    if (
      dock?.height &&
      !control.closest('.ta-dock') &&
      rect.bottom + gap > dock.top &&
      rect.top - gap < dock.bottom
    )
      return false;
    return control.contains(
      document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2),
    );
  }
  const client = builder.querySelector('select:enabled');
  if (client instanceof HTMLElement && visible(client)) return client;
  const controls = main.querySelectorAll<HTMLElement>('button:enabled, a[href], select:enabled');
  const nearby = Array.from(controls).find(
    (control) => !control.closest('.ta-dock') && visible(control),
  );
  if (nearby) return nearby;
  // At the filters, Tab should start at search. Farther down, keep the dock's place in the tab order.
  const filters = main.querySelector('.ta-filters')?.getBoundingClientRect();
  if (filters && filters.bottom > (masthead?.bottom ?? 0) && filters.top < window.innerHeight)
    return document.getElementById('server-directory');
  // On short screens a row can fill the gap between the masthead and the dock.
  // Anchor the tab order at the most visible row without scrolling it.
  const top = Math.max(0, masthead?.bottom ?? 0);
  const bottom = dock?.height ? Math.min(dock.top, window.innerHeight) : window.innerHeight;
  function mostVisible(scope: HTMLElement, selector: string) {
    let anchor: HTMLElement | undefined;
    let most = 0;
    for (const item of scope.querySelectorAll<HTMLElement>(selector)) {
      const rect = item.getBoundingClientRect();
      const amount = Math.min(rect.bottom, bottom) - Math.max(rect.top, top);
      if (amount > most) {
        most = amount;
        anchor = item;
      }
    }
    return anchor;
  }
  const row = mostVisible(main, '.ta-row');
  if (row) {
    const extra = row.querySelector<HTMLElement>('.ta-extra');
    if (extra && extra.getBoundingClientRect().top <= top) {
      return mostVisible(extra, '.ta-tools > *, .ta-more > *') ?? extra;
    }
    return row;
  }
  const jump = main.querySelector<HTMLElement>('.ta-jump');
  return jump && visible(jump) ? jump : main;
}
const count = (rows: AtlasRow[]) => rows.reduce((sum, r) => sum + r.tools.length, 0);
const norm = (s: string) => s.toLowerCase().replace(/[_-]/g, ' ');
export default function ToolAtlas({ rows }: { rows: AtlasRow[] }) {
  const [search, setSearch] = useState('');
  const query = norm(search.trim());
  const [category, setCategory] = useState('');
  const [pointed, point] = useState<AtlasId>();
  const [stack, setStack] = useState<Stack>({ client: 'claude-code', servers: [] });
  const [status, setStatus] = useState('');
  const revision = useRef(0);
  const pendingShare = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState(true);
  const builder = useRef<HTMLElement>(null);
  const focusAfterEdit = useRef<number | 'client' | Element | null>(null);
  const { client, servers: chosen } = stack;

  // Only return keyboard focus when the invoking button disappears or becomes
  // disabled. Preserve focus on surviving controls when history restores a stack.
  function rememberControl(event: ReactMouseEvent<HTMLButtonElement>, position: number | 'client') {
    if (event.detail === 0 && document.activeElement === event.currentTarget) {
      focusAfterEdit.current = position;
    }
  }
  useLayoutEffect(() => {
    const position = focusAfterEdit.current;
    focusAfterEdit.current = null;
    if (position === null || !builder.current) return;
    if (position instanceof Element) {
      // History restores scroll asynchronously. Wait for layout and respect intervening focus.
      const previousFocus = position;
      let lastY = window.scrollY;
      let stable = 0;
      let frame = requestAnimationFrame(restore);
      function restore() {
        if (
          !builder.current ||
          (document.activeElement !== document.body &&
            (document.activeElement !== previousFocus || !previousFocus.matches(':disabled')))
        )
          return;
        stable = lastY === window.scrollY ? stable + 1 : 0;
        lastY = window.scrollY;
        if (stable < 3) {
          frame = requestAnimationFrame(restore);
          return;
        }
        const destination = historyFocusTarget(builder.current);
        if (!destination) return;
        destination.dataset.historyFocus = 'true';
        try {
          destination.focus({ preventScroll: true });
        } finally {
          delete destination.dataset.historyFocus;
        }
      }
      return () => {
        cancelAnimationFrame(frame);
      };
    }
    const controls = builder.current.querySelectorAll<HTMLButtonElement>('.ta-picked button');
    const next = position === 'client' ? undefined : (controls[position] ?? controls[position - 1]);
    const target = next ?? builder.current.querySelector('select');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [stack]);
  const active = rows.filter(
    (row): row is AtlasRow & { id: ServerId } => buildable(row.id) && chosen.includes(row.id),
  );
  const config = configuration(stack);
  const path = clients[client].path;
  const visible = rows.flatMap((row) => {
    const server = directory[row.id];
    if (category && category !== server.group) return [];
    if (
      !query ||
      norm([row.id, server.name, server.summary, server.group].join(' ')).includes(query)
    )
      return [row];
    const tools = row.tools.filter((t) => norm(t.name + ' ' + (t.summary ?? '')).includes(query));
    return tools.length ? [{ ...row, tools }] : [];
  });

  useEffect(() => {
    const controller = new AbortController();
    function local() {
      try {
        const saved = localStorage.getItem(cache);
        if (!saved) return false;
        const loaded = localStackSchema.parse(JSON.parse(saved) as unknown);
        setStack({
          ...loaded,
          servers: loaded.servers.filter((key) => rows.some((r) => r.id === key)),
        });
        return true;
      } catch {
        return false;
      }
    }
    async function open() {
      const id = fragmentParams(location.hash).get('stack');
      try {
        if (id === null) {
          local();
          return;
        }
        if (!linkId.safeParse(id).success) throw Error();
        const loaded = stackSchema.parse(
          await stackJSON('/stacks.json?id=' + id, controller.signal),
        );
        if (!loaded.servers.every((key) => rows.some((r) => r.id === key))) throw Error();
        if (!controller.signal.aborted) {
          setStack(loaded);
          setStatus('Shared stack loaded. Changes stay on this device.');
        }
      } catch {
        if (!controller.signal.aborted)
          setStatus(
            local()
              ? 'This link could not be opened. Your local selection is shown.'
              : 'This stack could not be opened. Check the link or try again.',
          );
      } finally {
        if (!controller.signal.aborted) setReady(true);
      }
    }
    function changeStack(event: HashChangeEvent) {
      const previous = fragmentParams(new URL(event.oldURL).hash).get('stack');
      const next = fragmentParams(new URL(event.newURL).hash).get('stack');
      // atlas-intent.js keeps the stack fragment for skip, directory and builder clicks.
      // Back to a local section (even #builder) must restore the local selection.
      if (previous === next) return;
      controller.abort();
      if (next !== null) {
        location.reload();
        return;
      }
      const focused = document.activeElement;
      if (builder.current?.contains(focused)) focusAfterEdit.current = focused;
      invalidateShare();
      if (!local()) setStack({ client: 'claude-code', servers: [] });
      setReady(true);
    }
    window.addEventListener('hashchange', changeStack);
    void open();
    return () => {
      controller.abort();
      pendingShare.current?.abort();
      window.removeEventListener('hashchange', changeStack);
    };
  }, [rows]);

  useEffect(() => {
    if (!ready) return;
    // The head script atlas-intent.js captures wheel, touch, pointer and keyboard
    // input from first paint through the shared stack fetch. Stop it on every load.
    document.dispatchEvent(new Event('atlas:ready'));
    // The static directory owns these fragments when scripting is disabled.
    if (
      location.hash.startsWith('#server-') &&
      !document.documentElement.dataset.atlasInteracted &&
      document.activeElement === document.body &&
      window.scrollY === 0
    ) {
      const button = document.getElementById(location.hash.slice(1));
      button?.scrollIntoView({ block: 'center', behavior: 'instant' });
      button?.focus({ preventScroll: true });
    }
    if (
      fragmentParams(location.hash).has('stack') &&
      !document.documentElement.dataset.atlasInteracted &&
      document.activeElement === document.body &&
      matchMedia('(max-width: 900px)').matches
    )
      showBuilder();
  }, [ready]);

  function showBuilder() {
    const el = document.getElementById('builder');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'start' });
  }

  function invalidateShare() {
    revision.current++;
    pendingShare.current?.abort();
    pendingShare.current = null;
    setBusy(false);
    setLink('');
    setStatus('');
  }
  function update(next: Stack) {
    invalidateShare();
    setStack(next);
    const params = fragmentParams(location.hash);
    if (params.has('stack')) {
      params.delete('stack');
      const url = new URL(location.href);
      url.hash = params.toString();
      history.replaceState(history.state, '', url);
    }
    try {
      localStorage.setItem(cache, JSON.stringify(next));
    } catch {
      /* Storage is optional. */
    }
  }
  function updateServers(next: ServerId[]) {
    update({ client, servers: next });
    document.dispatchEvent(new Event('stack-edit'));
  }
  function toggle(id: ServerId) {
    const removing = chosen.includes(id);
    updateServers(removing ? chosen.filter((k) => k !== id) : [...chosen, id]);
    setStatus(
      servers[id].name + (removing ? ' removed from your stack.' : ' added to your stack.'),
    );
  }
  async function copy(value: string, message: string, version = revision.current) {
    try {
      await navigator.clipboard.writeText(value);
      if (version === revision.current) setStatus(message);
    } catch {
      if (version !== revision.current) return;
      setStatus('Copy unavailable. Select the text to copy it manually.');
      setPreview(true);
    }
  }
  async function share() {
    if (pendingShare.current) return;
    const version = revision.current;
    const controller = new AbortController();
    pendingShare.current = controller;
    setBusy(true);
    setStatus('');
    try {
      const data = await stackJSON('/stacks.json', controller.signal, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stack),
      });
      if (!data || typeof data !== 'object' || !('id' in data)) throw Error();
      const url = location.origin + location.pathname + '#stack=' + linkId.parse(data.id);
      if (version !== revision.current) return;
      setLink(url);
      await copy(url, 'Stack link copied.', version);
    } catch {
      if (version === revision.current)
        setStatus('Sharing is unavailable. You can still download the configuration.');
    } finally {
      if (pendingShare.current === controller) {
        pendingShare.current = null;
        setBusy(false);
      }
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([config + '\n'], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = path.split('/').at(-1) ?? 'mcp.json';
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    setStatus('Save this configuration as ' + path + '.');
  }
  const waiting = !ready;
  return (
    <>
      <AtlasHorizon rows={rows} visible={visible} active={active} pointed={pointed} />
      <div className="ta-work shell">
        <section
          id="server-directory"
          tabIndex={-1}
          aria-label="Server directory"
          className="ta-directory"
        >
          <div className="ta-filters">
            <label className="ta-search">
              <Icon icon={Search01Icon} size={20} />
              <input
                aria-label="Search servers and tools"
                type="search"
                placeholder="Search servers and tools…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
              />
            </label>
            <label className="ta-select">
              <Icon icon={FilterHorizontalIcon} size={18} />
              <select
                aria-label="Category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                }}
              >
                <option value="">All categories</option>
                {[...new Set(rows.map((r) => directory[r.id].group))].sort().map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
              <Icon icon={ArrowDown01Icon} size={18} />
            </label>
          </div>
          <div className="ta-caption" aria-live="polite">
            <span>
              {visible.length} {visible.length === 1 ? 'server' : 'servers'} <b> / </b>{' '}
              {count(visible)} {count(visible) === 1 ? 'tool' : 'tools'}
            </span>
            {query || category ? (
              <button
                aria-label="Reset filters"
                onClick={() => {
                  setSearch('');
                  setCategory('');
                }}
              >
                {category || 'Reset filters'}
                <Icon icon={Cancel01Icon} size={15} />
              </button>
            ) : (
              <span>Alphabetical</span>
            )}
          </div>
          <ul inert={waiting} className="ta-rows">
            {rows.map((row, index) => (
              <DirectoryRow
                key={row.id}
                index={index}
                point={point}
                ready={ready}
                row={visible.find((r) => r.id === row.id)}
                selected={buildable(row.id) && chosen.includes(row.id)}
                toggle={() => {
                  if (buildable(row.id)) toggle(row.id);
                }}
                query={query}
                client={client}
              />
            ))}
          </ul>
          {!visible.length && (
            <p className="ta-empty">No matching tools. Try a server name or clear the filters.</p>
          )}
          <p className="ta-provenance">
            Counts reflect indexed tools. Installed versions and permissions can change
            availability.
          </p>

          <div className="ta-dock">
            <a className="ta-jump" href="#builder">
              <Icon icon={Layers01Icon} size={19} /> Stack Builder{' '}
              <span>
                {active.length} {active.length === 1 ? 'server' : 'servers'}
              </span>
            </a>
          </div>
        </section>
        <aside
          ref={builder}
          tabIndex={-1}
          id="builder"
          className="ta-builder"
          aria-labelledby="builder-title"
        >
          <div className="ta-builder-title">
            <Icon icon={Layers01Icon} size={26} />
            <h2 id="builder-title">Stack Builder</h2>
            <button
              disabled={waiting || !chosen.length}
              onClick={(event) => {
                rememberControl(event, 'client');
                updateServers([]);
                setStatus('Stack cleared.');
              }}
            >
              Clear
            </button>
          </div>
          <label className="ta-target">
            Client{' '}
            <span className="ta-select">
              <Icon icon={TerminalIcon} size={18} />
              <select
                value={client}
                disabled={waiting}
                onChange={(e) => {
                  update({ ...stack, client: e.target.value as Client });
                }}
              >
                {Object.entries(clients).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value.label}
                  </option>
                ))}
              </select>
              <Icon icon={ArrowDown01Icon} size={18} />
            </span>
          </label>
          {active.length ? (
            <>
              <ul className="ta-picked">
                {active.map(({ id, tools }, index) => (
                  <li key={id}>
                    <Glyph id={id} />
                    <span>{servers[id].name}</span>
                    <small>{tools.length} tools</small>
                    <button
                      disabled={waiting}
                      aria-label={'Remove ' + servers[id].name}
                      onKeyDown={(event) => {
                        // Focus moves to another Remove control before Enter is released.
                        if (event.key === 'Enter' && event.repeat) event.preventDefault();
                      }}
                      onClick={(event) => {
                        rememberControl(event, index);
                        toggle(id);
                      }}
                    >
                      <Icon icon={Cancel01Icon} size={18} />
                    </button>
                  </li>
                ))}
              </ul>
              {active.some((r) => needsSetup(r.id)) && (
                <div className="ta-warning">
                  <strong>Before use</strong>
                  {active
                    .filter((r) => needsSetup(r.id))
                    .map((r) => (
                      <p key={r.id}>
                        <a href={'/' + r.id + '/'}>{servers[r.id].name}</a> · {servers[r.id].note}
                      </p>
                    ))}
                </div>
              )}
              <div className="ta-preview">
                <div>
                  <button
                    onClick={() => {
                      setPreview(!preview);
                    }}
                    aria-expanded={preview}
                  >
                    <Icon icon={FileCodeIcon} />
                    {path}
                    <Icon icon={ArrowDown01Icon} size={18} />
                  </button>
                  <button
                    aria-label="Copy configuration"
                    onClick={() => void copy(config, 'Configuration copied.')}
                  >
                    {status === 'Configuration copied.' ? (
                      <>
                        <Icon icon={Tick02Icon} size={18} /> Copied
                      </>
                    ) : (
                      <>
                        <Icon icon={Copy01Icon} size={18} /> Copy
                      </>
                    )}
                  </button>
                </div>
                {preview && <Preview config={config} />}
              </div>
              <div className="ta-actions">
                <button className="ta-download" onClick={download}>
                  <Icon icon={Download02Icon} size={19} />
                  Download config
                </button>
                <button disabled={waiting || busy} onClick={() => void share()}>
                  <Icon icon={Link01Icon} size={18} />
                  {busy ? 'Saving…' : 'Share'}
                </button>
              </div>
              <p className="ta-privacy">
                Share saves only the client and server names. Anyone with the link can view this
                stack.
              </p>
              {link && (
                <input
                  aria-label="Stack link"
                  className="ta-link"
                  value={link}
                  readOnly
                  onFocus={(e) => {
                    e.currentTarget.select();
                  }}
                />
              )}
            </>
          ) : (
            <div className="ta-empty">
              <StackPlate />
              <strong>{ready ? 'Your stack is empty' : 'Opening stack…'}</strong>
              <p>
                Use + to add servers, then download one configuration for {clients[client].label}.
              </p>
              {rows.some((r) => r.id === 'alexandria-mcp') &&
                rows.some((r) => r.id === 'codecalc') && (
                  <button
                    disabled={waiting}
                    onClick={(event) => {
                      rememberControl(event, 'client');
                      updateServers(['alexandria-mcp', 'codecalc']);
                      setStatus('Research stack added. Alexandria MCP and CodeCalc selected.');
                    }}
                  >
                    Try a research stack <Icon icon={Add01Icon} size={18} />
                  </button>
                )}
            </div>
          )}
          <p role="status" className="ta-status">
            {status}
          </p>
        </aside>
      </div>
    </>
  );
}
