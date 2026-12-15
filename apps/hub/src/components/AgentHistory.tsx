import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';

const files = [
  {
    name: 'search.ts',
    events: [
      ['09:14', 'Claude Code', 'Added prefix matching to vault search.'],
      ['10:06', 'Codex', 'Fixed duplicate results when titles match.'],
      ['11:22', 'Cursor', 'Added a test for mixed-case queries.'],
    ],
  },
  {
    name: 'theme.css',
    events: [
      ['09:42', 'Cursor', 'Added a light palette for the project list.'],
      ['10:31', 'Claude Code', 'Improved contrast on the selected row.'],
    ],
  },
];

export default function AgentHistory({ handoff = true }: { handoff?: boolean }) {
  const [active, setActive] = useState<string>();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  const reduced = useReducedMotion();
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
            <ol aria-label={file.name + ' changes'}>
              {file.events.map(([time, agent, action], i) => (
                <motion.li
                  key={time}
                  initial={!active || reduced !== false ? false : { opacity: 0.5, y: 4 }}
                  animate={active && reduced === false ? { opacity: 1, y: 0 } : undefined}
                  transition={{ duration: 0.16, delay: i * 0.035 }}
                  className="relative grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 py-4 pl-6"
                >
                  {i < file.events.length - 1 && (
                    <span
                      aria-hidden
                      className="history-line absolute left-1 top-6 h-full w-px origin-top bg-(--graph-ink)/60"
                    />
                  )}
                  <span
                    aria-hidden
                    className="absolute top-5 left-0 size-[9px] rounded-full border border-(--graph-ink) bg-paper"
                  />
                  <span className="panel-label">{time}</span>
                  <strong className="text-(--graph-ink)">{agent}</strong>
                  <span className="col-start-2 text-ink">{action}</span>
                </motion.li>
              ))}
            </ol>
          </TabsContent>
        ))}
      </Tabs>
      {handoff && (!active || active === 'search.ts') && (
        <a
          className="mt-3 inline-flex min-h-11 items-center gap-2 border-t border-border pt-3 text-sm font-medium text-(--board-ink) hover:underline"
          href="/caravanserai/#demo"
        >
          Finish the task in Caravanserai →
        </a>
      )}
    </section>
  );
}
