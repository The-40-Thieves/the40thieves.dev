import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  Layers3,
  Link2,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  FileJson2,
  Globe2,
  Terminal,
} from 'lucide-react';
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
              <ChevronDown size={15} />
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
            {selected ? <Check size={19} /> : <Plus size={19} />}
          </button>
        ) : (
          <a className="ta-add" href={docs} aria-label={'Setup guide for ' + server.name}>
            <ArrowUpRight size={18} />
          </a>
        )}
      </div>
      {expanded && (
        <div className="ta-extra">
          <p className="ta-note">
            {http ? <Globe2 size={15} /> : <Terminal size={15} />} {http ? 'HTTP' : 'stdio'} ·{' '}
            {server.note}
          </p>
          {row.verified > 0 && (
            <p className="ta-note">{row.verified} references match the last verified deployment.</p>
          )}
          <div className="ta-tools">
            {tools.slice(0, limit).map((t) =>
              t.href ? (
                <a href={t.href} key={t.name} title={t.summary}>
                  {t.name}
                  <ArrowUpRight size={12} />
                </a>
              ) : (
                <span key={t.name} title={t.summary}>
                  {t.name}
                </span>
              ),
            )}
          </div>
          <div className="ta-more">
            {tools.length > limit && (
              <button
                onClick={() => {
                  setLimit(limit + 36);
                }}
              >
                Show more ({tools.length - limit})
              </button>
            )}
            <a href={'/' + id + '/'}>
              Project <ArrowUpRight size={14} />
            </a>
            <a href={docs}>
              {docs.startsWith('https://github.com/') ? 'Source' : 'Docs'}{' '}
              <ArrowUpRight size={14} />
            </a>
            {install && (
              <a href={install}>
                Install in {clients[client].label} <ArrowUpRight size={14} />
              </a>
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
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState(true);
  const builder = useRef<HTMLElement>(null);
  const focusAfterEdit = useRef<number | 'client' | null>(null);
  const { client, servers: chosen } = stack;

  // Only return keyboard focus when the invoking button disappears or becomes
  // disabled. Directory edits, pointer input and restored stacks keep their place.
  function rememberControl(event: ReactMouseEvent<HTMLButtonElement>, position: number | 'client') {
    if (event.detail === 0 && document.activeElement === event.currentTarget) {
      focusAfterEdit.current = position;
    }
  }
  useLayoutEffect(() => {
    const position = focusAfterEdit.current;
    focusAfterEdit.current = null;
    if (position === null || !builder.current) return;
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
    async function open() {
      const id = new URLSearchParams(location.hash.slice(1)).get('stack');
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
      try {
        if (id === null) {
          local();
          return;
        }
        if (!linkId.safeParse(id).success) throw Error();
        const result = await fetch('/stacks.json?id=' + id, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        });
        if (!result.ok) throw Error();
        const loaded = stackSchema.parse(await result.json());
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
    function reload(event: HashChangeEvent) {
      const hash = new URL(event.newURL).hash;
      if (hash.startsWith('#stack=') || (!hash && new URL(event.oldURL).hash.startsWith('#stack=')))
        location.reload();
    }
    // A skip link should move focus without replacing the shared stack fragment.
    const skipLink = document.querySelector<HTMLAnchorElement>('a.skip-link[href="#main-content"]');
    function skip(event: MouseEvent) {
      if (
        !location.hash.startsWith('#stack=') ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const main = document.getElementById('main-content');
      if (!main) return;
      event.preventDefault();
      document.documentElement.dataset.atlasInteracted = 'true';
      main.focus({ preventScroll: true });
      main.scrollIntoView();
    }
    skipLink?.addEventListener('click', skip, { signal: controller.signal });
    window.addEventListener('hashchange', reload);
    void open();
    return () => {
      controller.abort();
      window.removeEventListener('hashchange', reload);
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
      location.hash.startsWith('#stack=') &&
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

  function update(next: Stack) {
    revision.current++;
    setStack(next);
    setLink('');
    setStatus('');
    if (location.hash.startsWith('#stack='))
      history.replaceState(null, '', location.pathname + location.search);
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
    const version = revision.current;
    setBusy(true);
    setStatus('');
    try {
      const res = await fetch('/stacks.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stack),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw Error();
      const data: unknown = await res.json();
      if (!data || typeof data !== 'object' || !('id' in data)) throw Error();
      const url = location.origin + location.pathname + '#stack=' + linkId.parse(data.id);
      if (version !== revision.current) return;
      setLink(url);
      await copy(url, 'Stack link copied.', version);
    } catch {
      if (version === revision.current)
        setStatus('Sharing is unavailable. You can still download the configuration.');
    } finally {
      setBusy(false);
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
        <section id="server-directory" aria-label="Server directory" className="ta-directory">
          <div className="ta-filters">
            <label className="ta-search">
              <Search size={19} />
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
              <SlidersHorizontal size={16} />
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
              <ChevronDown size={15} />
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
                {category ? category + ' ×' : 'Reset filters'}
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
            <button className="ta-jump" onClick={showBuilder}>
              <Layers3 size={17} /> Stack Builder{' '}
              <span>
                {active.length} {active.length === 1 ? 'server' : 'servers'}
              </span>
            </button>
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
            <Layers3 size={23} />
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
              <Terminal size={16} />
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
              <ChevronDown size={16} />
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
                      <X size={16} />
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
                    <FileJson2 size={15} />
                    {path}
                    <ChevronDown size={14} />
                  </button>
                  <button
                    aria-label="Copy configuration"
                    onClick={() => void copy(config, 'Configuration copied.')}
                  >
                    {status === 'Configuration copied.' ? (
                      <>
                        <Check size={16} /> Copied
                      </>
                    ) : (
                      <>
                        <Copy size={16} /> Copy
                      </>
                    )}
                  </button>
                </div>
                {preview && <Preview config={config} />}
              </div>
              <div className="ta-actions">
                <button className="ta-download" onClick={download}>
                  <Download size={17} />
                  Download config
                </button>
                <button disabled={waiting || busy} onClick={() => void share()}>
                  <Link2 size={17} />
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
                    Try a research stack <Plus size={15} />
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
