import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { searchGuides } from '../lib/guide-search.ts';
import { createRoot } from 'react-dom/client';
import MiniSearch from 'minisearch';
import { ArrowUpRight, CornerDownLeft } from 'lucide-react';
import type { Destination } from '../pages/search.json.ts';
import { Command, CommandInput, CommandList, CommandItem } from './ui/command';

function Preview({ item }: { item: Destination }) {
  const graph = item.href.includes('agent-graph');
  const board = item.href.includes('caravanserai') || item.href.endsWith('#handoff');
  const vault = item.href.includes('reliquary-tc');
  return (
    <aside className="destination-preview" aria-label="Selected destination">
      <svg
        viewBox="0 0 240 104"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        className={graph ? 'text-(--graph-ink)' : board ? 'text-(--board-ink)' : 'text-accent'}
      >
        <path d="M8 52H232M120 5V99M41 14V90M199 14V90" strokeDasharray="2 5" opacity=".38" />
        {vault ? (
          <g>
            {[12, 19, 25, 32, 38, 46].map((r) => (
              <circle
                key={r}
                cx="120"
                cy="52"
                r={r}
                strokeDasharray={r === 46 ? '1 3' : r === 25 ? '4 3' : undefined}
                opacity={r / 52}
              />
            ))}
            <path d="M107 52h26m-13-13v26" stroke="var(--red)" strokeWidth="2" />
          </g>
        ) : graph ? (
          <g>
            <path d="M22 78H70C102 78 94 28 128 28H213M63 78H208M110 52H178" />
            {[
              [40, 78],
              [68, 78],
              [107, 52],
              [146, 28],
              [184, 28],
              [174, 78],
            ].map(([cx, cy]) => (
              <circle key={cx} cx={cx} cy={cy} r="5" fill="var(--background)" />
            ))}
          </g>
        ) : board ? (
          <g>
            {[48, 100, 152].map((x) => (
              <g key={x}>
                <rect x={x} y="16" width="41" height="72" rx="4" />
                <rect
                  x={x + 5}
                  y={x === 100 ? 51 : 28}
                  width="31"
                  height="22"
                  rx="2"
                  fill="var(--accent-soft)"
                />
              </g>
            ))}
          </g>
        ) : (
          <g>
            {Array.from({ length: 18 }, (_, i) => (
              <path
                key={i}
                d={[
                  'M12',
                  68 + i,
                  'C82',
                  18 + i,
                  119,
                  110 - i,
                  170,
                  32 + i,
                  'Q190',
                  10 + i * 2,
                  228,
                  24 + i * 2,
                ].join(' ')}
                strokeOpacity=".55"
                strokeWidth=".8"
              />
            ))}
          </g>
        )}
      </svg>
      <small className="panel-label">{item.kind}</small>
      <h3>{item.title}</h3>
      {item.text && <p>{item.text}</p>}
      {item.actions?.map((a) => (
        <a key={a.href} href={a.href}>
          {a.label} →
        </a>
      ))}
    </aside>
  );
}
function Palette({
  items,
  initial,
  recent,
  index,
  dialog,
}: {
  items: Destination[];
  recent: Destination[];
  initial: string;
  index: MiniSearch;
  dialog: HTMLDialogElement;
}) {
  const [query, setQuery] = useState(initial);
  const [highlight, setHighlight] = useState('');
  const phrase = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const [extra, setExtra] = useState<{ term: string; hits: Destination[] }>();
  const keyboard = useRef(true);
  const [hovering, setHovering] = useState(false);
  // A new query selects the first match, even if it was already selected before scrolling.
  useLayoutEffect(() => {
    const list = dialog.querySelector<HTMLElement>('[cmdk-list]');
    keyboard.current = true;
    if (list) {
      list.style.removeProperty('--match-height');
      list.scrollTop = 0;
    }
    const body = dialog.querySelector<HTMLElement>('.search-body');
    if (body) body.scrollTop = 0;
    dialog.scrollTop = 0;
  }, [dialog, query]);

  useEffect(() => {
    if (phrase.length < 3 || phrase.length > 240) return;
    const controller = new AbortController();
    const stop = () => {
      controller.abort();
    };
    dialog.addEventListener('close', stop);
    const timer = window.setTimeout(() => {
      const projects = items.flatMap((i) =>
        i.slug && i.kind === 'Project' ? [{ slug: i.slug, name: i.title }] : [],
      );
      void searchGuides(phrase, projects, controller.signal)
        .then((matches) => {
          if (!controller.signal.aborted)
            setExtra({
              term: phrase,
              hits: matches.map((m) => ({
                title: m.heading === m.title ? m.title : m.title + ' · ' + m.heading,
                kind: 'Guide',
                href: m.href,
                text: m.text,
                revision: m.revision,
              })),
            });
        })
        .catch(() => {
          if (!controller.signal.aborted) setExtra({ term: phrase, hits: [] });
        });
    }, 220);
    return () => {
      stop();
      dialog.removeEventListener('close', stop);
      window.clearTimeout(timer);
    };
  }, [phrase, dialog, items]);
  const base = phrase
    ? index
        .search(query.trim(), {
          prefix: true,
          fuzzy: query.length > 3 ? 0.2 : false,
          boost: { title: 5 },
          boostDocument: (id) => {
            const item = items[Number(id)];
            if (item.title.toLowerCase() === phrase) return 60;
            if (item.tasks?.some((task) => task.toLowerCase() === phrase)) return 50;
            const project = item.kind === 'Project' || item.kind === 'In development';
            return project && item.title.toLowerCase().startsWith(query.trim().toLowerCase())
              ? 3
              : 1;
          },
          combineWith: 'AND',
        })
        .slice(0, 15)
        .map((hit) => items[Number(hit.id)])
    : [...recent, ...items.filter((item) => !recent.includes(item))].slice(0, 11);
  const hits = extra?.term === phrase ? extra.hits : [];
  const ordinary = base.filter((item) => !hits.some((m) => m.href === item.href));
  const results = [...ordinary.slice(0, 3), ...hits, ...ordinary.slice(3)].slice(0, 15);
  const selected = results.find((item) => item.href === highlight) ?? results.at(0);
  const match = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Keep the previous height while hovering so the target cannot slide
    // away from the pointer between selection and click.
    if (hovering) return;
    const row = match.current;
    const list = row?.closest<HTMLElement>('[cmdk-list]');
    if (!row || !list) return;
    // A wrapped keyboard selection takes priority over the preview's swipe area.
    const measure = () => {
      list.style.setProperty('--match-height', String(row.offsetHeight) + 'px');
    };
    measure();
    if (keyboard.current) {
      // cmdk scrolls before the row's new height takes effect.
      row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } else {
      // On pointer exit, only adjust a partially visible match inside the
      // list. Leave the surrounding preview and the user's page position alone.
      const box = row.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (box.top < bounds.bottom && box.bottom > bounds.top && box.height <= bounds.height) {
        if (box.top < bounds.top) list.scrollTop += box.top - bounds.top;
        else if (box.bottom > bounds.bottom) list.scrollTop += box.bottom - bounds.bottom;
      }
    }
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => {
      observer.disconnect();
    };
  }, [selected?.href, query, hovering]);
  return (
    <Command
      label="Search the site"
      loop
      shouldFilter={false}
      value={selected?.href ?? ''}
      onValueChange={setHighlight}
      onKeyDownCapture={() => {
        keyboard.current = true;
        setHovering(false);
      }}
    >
      <CommandInput
        autoFocus
        placeholder="Search the site"
        value={query}
        onValueChange={(value) => {
          setQuery(value);
          setHighlight('');
        }}
      />
      <div className="search-body">
        {!phrase && (
          <div
            className="search-suggestions flex flex-wrap gap-2 border-b border-border px-2 py-3"
            role="group"
            aria-label="Suggested searches"
          >
            {items
              .filter((item) => item.kind !== 'Demo' && item.suggest !== false)
              .flatMap((item) => item.tasks?.slice(0, 1) ?? [])
              .map((task) => (
                <button
                  key={task}
                  type="button"
                  className="quiet-action"
                  onClick={() => {
                    setHighlight('');
                    setQuery(task);
                    dialog.querySelector<HTMLInputElement>('[cmdk-input]')?.focus();
                  }}
                >
                  {task}
                </button>
              ))}
          </div>
        )}
        <div className="catalog-results">
          <CommandList
            data-single-or-empty={results.length <= 1 ? '' : undefined}
            onPointerMoveCapture={(event) => {
              if (event.pointerType === 'touch') return;
              keyboard.current = false;
              setHovering(true);
            }}
            onPointerLeave={() => {
              setHovering(false);
            }}
          >
            {results.length === 0 && (
              <p role="status" className="p-6 text-muted-foreground">
                {phrase.length >= 3 && phrase.length <= 240 && extra?.term !== phrase
                  ? 'Searching guides…'
                  : 'No results. Try “file history”, “share notes” or a project name.'}
              </p>
            )}
            {results.map((item) => (
              <CommandItem
                key={item.href}
                ref={item === selected ? match : undefined}
                value={item.href}
                onSelect={() => {
                  dialog.close();
                  window.location.assign(item.href);
                }}
              >
                <span className="min-w-0 wrap-anywhere">{item.title}</span>
                <span className="ml-auto shrink-0 max-w-1/2 text-xs text-muted-foreground">
                  {!phrase && recent.includes(item) ? 'Recent' : item.kind}
                </span>
                {item.href.startsWith('https:') ? (
                  <ArrowUpRight aria-hidden />
                ) : (
                  <CornerDownLeft aria-hidden />
                )}
              </CommandItem>
            ))}
          </CommandList>
          {selected && <Preview item={selected} />}
        </div>
      </div>
      <div className="keys" aria-hidden="true">
        <span>↑ ↓ Navigate</span>
        <span>↵ Open</span>
        <span>Esc Close</span>
      </div>
    </Command>
  );
}

export function createPalette(dialog: HTMLDialogElement, host: HTMLElement, items: Destination[]) {
  const index = new MiniSearch({
    fields: ['title', 'slug', 'kind', 'text', 'tasks', 'claim', 'aliases'],
  });
  index.addAll(items.map((item, id) => ({ ...item, tasks: item.tasks?.join(' '), id })));
  const root = createRoot(host);
  let key = 0;
  return (initial: string) => {
    let recent: Destination[] = [];
    try {
      const paths = localStorage.getItem('the40thieves.recent')?.split('|') ?? [];
      recent = paths
        .flatMap((path) =>
          items.filter((item) => item.href === path && item.href !== location.pathname),
        )
        .slice(0, 3);
    } catch {
      /* Private browsing can disable storage. */
    }
    root.render(
      <Palette
        initial={initial}
        recent={recent}
        key={++key}
        items={items}
        index={index}
        dialog={dialog}
      />,
    );
  };
}
