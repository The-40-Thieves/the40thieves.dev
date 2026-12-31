import { ArrowRight02Icon } from '@hugeicons/core-free-icons';
import { Icon } from './ui/Icon';
import { useEffect, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';

// The same agent stays on the same track as the reader switches files.
const tracks = { 'Claude Code': 12, Codex: 42, Cursor: 27 };
const files = [
  {
    name: 'search.ts',
    events: [
      [
        '09:14',
        'Claude Code',
        'Added prefix matching to vault search.',
        'title === query',
        'title.startsWith(query)',
      ],
      [
        '10:06',
        'Codex',
        'Fixed duplicate results when titles match.',
        'return matches;',
        'return [...new Set(matches)];',
      ],
      [
        '11:22',
        'Cursor',
        'Added a test for mixed-case queries.',
        '',
        "expect(search('MAP')).toEqual(search('map'));",
      ],
    ],
  },
  {
    name: 'theme.css',
    events: [
      [
        '09:42',
        'Cursor',
        'Added a light palette for the project list.',
        'color-scheme: dark;',
        'color-scheme: light dark;',
      ],
      [
        '10:31',
        'Claude Code',
        'Improved contrast on the selected row.',
        'color: var(--muted);',
        'color: var(--foreground);',
      ],
    ],
  },
] as const;

export default function AgentHistory({ handoff = true }: { handoff?: boolean }) {
  const [active, setActive] = useState<string>();
  const [selected, select] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  return (
    <section className="tool-panel" aria-label="Sample file history">
      <header className="panel-head">
        <strong>File history</strong>
        <span className="panel-label">Sample sessions</span>
      </header>
      <Tabs
        className="install-set"
        value={active ?? files[0].name}
        onValueChange={(value) => {
          setActive(String(value));
          select(0);
        }}
      >
        <TabsList aria-label="Sample files">
          {files.map((file) => (
            <TabsTrigger key={file.name} value={file.name} disabled={!ready}>
              {file.name}
            </TabsTrigger>
          ))}
        </TabsList>
        {files.map((file) => (
          <TabsContent key={file.name} value={file.name}>
            <ol aria-label={file.name + ' changes'} className="file-trace">
              {file.events.map(([time, agent, action], i) => {
                const next = file.events.at(i + 1);
                const x = tracks[agent];
                const end = next && tracks[next[1]];
                const current = i === selected;
                return (
                  <li key={time}>
                    <button
                      type="button"
                      aria-pressed={current}
                      disabled={!ready}
                      onClick={() => {
                        select(i);
                      }}
                    >
                      <span className="trace-track" aria-hidden>
                        {end && (
                          <svg width="54" viewBox="0 0 54 100" preserveAspectRatio="none">
                            <path
                              d={`M${String(x)} 0 C${String(x)} 54 ${String(end)} 46 ${String(end)} 100`}
                              pathLength="1"
                            />
                          </svg>
                        )}
                        <svg width="54" height="24" viewBox="0 0 54 24">
                          <circle cx={x} cy="12" r="9" />
                          <circle cx={x} cy="12" r="4" />
                        </svg>
                      </span>
                      <span className="trace-entry">
                        <time className="panel-label">{time}</time>
                        <strong>{agent}</strong>
                        <span>{action}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="trace-change" aria-live="polite" aria-atomic="true">
              {file.events.map(
                ([time, agent, , before, after], i) =>
                  i === selected && (
                    <div key={time}>
                      <span className="panel-label">
                        {file.name} · {time} · {agent}
                      </span>
                      {before && (
                        <code>
                          <span className="sr-only">Removed </span>
                          <span aria-hidden>−</span>
                          {before}
                        </code>
                      )}
                      <code>
                        <span className="sr-only">Added </span>
                        <span aria-hidden>+</span>
                        {after}
                      </code>
                    </div>
                  ),
              )}
            </div>
          </TabsContent>
        ))}
      </Tabs>
      {handoff && (!active || active === 'search.ts') && (
        <a
          className="mt-3 inline-flex min-h-11 items-center gap-2 border-t border-border pt-3 text-sm font-medium text-(--board-ink) hover:underline"
          href="/caravanserai/#demo"
        >
          Finish the task in Caravanserai <Icon icon={ArrowRight02Icon} />
        </a>
      )}
    </section>
  );
}
