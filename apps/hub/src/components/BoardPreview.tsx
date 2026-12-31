import { ArrowRight02Icon, RotateCcwIcon } from '@hugeicons/core-free-icons';
import { Icon } from './ui/Icon';
import { useEffect, useId, useRef, useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';

const lanes = ['Ready', 'In progress', 'Done'];
const initial = [
  { id: 'search', task: 'Add vault search', agent: 'Codex', lane: 0 },
  { id: 'notes', task: 'Review linked notes', agent: 'Claude Code', lane: 1 },
  { id: 'test', task: 'Verify import', agent: 'Cursor', lane: 2 },
];
export default function BoardPreview() {
  const group = useId();
  const nextFocus = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  const [cards, setCards] = useState(initial);
  const [tracked, setTracked] = useState('search');
  const task = cards.find((card) => card.id === tracked);
  const [message, setMessage] = useState('Move a sample task to see its handoff.');
  const animate = useReducedMotion() === false;
  return (
    <div className="tool-panel @container">
      <div className="panel-head">
        <strong>Caravanserai preview</strong>
        <button
          disabled={!ready}
          className="quiet-action flex items-center gap-2"
          onClick={() => {
            setCards(initial);
            setTracked('search');
            setMessage('Preview reset.');
          }}
        >
          <Icon icon={RotateCcwIcon} />
          Reset
        </button>
      </div>
      <p className="mb-5 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span className="font-mono text-(--board-ink)">search.ts</span>
        {cards.find((card) => card.id === 'search')?.lane === 2
          ? 'Prefix matching is complete.'
          : 'Use prefix matching for vault search.'}
      </p>
      {cards.find((card) => card.id === 'search')?.lane === 2 && (
        <a
          href="/reliquary-tc/#sample-vault-search"
          className="inline-flex min-h-11 items-center text-accent hover:underline"
        >
          Return to the saved decision <Icon icon={ArrowRight02Icon} />
        </a>
      )}
      {task && (
        <div className="handoff-path" aria-label="Task progress" role="group">
          <p>
            {task.task} <span className="panel-label">{task.agent}</span>
          </p>
          <ol>
            {lanes.map((lane, i) => (
              <li
                key={lane}
                className="panel-label"
                aria-current={i === task.lane ? 'step' : undefined}
                data-reached={i <= task.lane}
              >
                {lane}
              </li>
            ))}
          </ol>
        </div>
      )}
      <LayoutGroup id={group}>
        <div className="grid gap-4 @lg:grid-cols-3">
          {lanes.map((lane, i) => (
            <section key={lane} className="min-w-0">
              <h3 className="panel-label mb-2">
                {lane} · {cards.filter((card) => card.lane === i).length}
              </h3>
              {cards
                .filter((card) => card.lane === i)
                .map((card) => (
                  <motion.div
                    key={card.id}
                    className="relative mb-2 rounded-xl border border-border border-l-2 border-l-(--board-ink) bg-paper p-4"
                    tabIndex={-1}
                    ref={(element) => {
                      if (element && nextFocus.current === card.id) {
                        nextFocus.current = null;
                        (element.querySelector('button') ?? element).focus({ preventScroll: true });
                      }
                    }}
                    layout={animate ? 'position' : false}
                    layoutId={animate ? card.id : undefined}
                    transition={{ layout: { duration: 0.42, ease: [0.19, 0.87, 0.29, 1] } }}
                  >
                    <strong>{card.task}</strong>
                    <div className="mt-2 text-accent">{card.agent}</div>
                    {i < 2 && (
                      <button
                        disabled={!ready}
                        type="button"
                        className="quiet-action mt-3 flex items-center gap-2"
                        aria-label={(i === 0 ? 'Start ' : 'Complete ') + card.task}
                        onClick={(event) => {
                          if (event.detail === 0) nextFocus.current = card.id;
                          setTracked(card.id);
                          setCards((previous) =>
                            previous.map((item) =>
                              item.id === card.id ? { ...item, lane: i + 1 } : item,
                            ),
                          );
                          setMessage(
                            card.agent +
                              (i === 0 ? ' started “' : ' completed “') +
                              card.task +
                              '”.',
                          );
                        }}
                      >
                        {i === 0 ? 'Start' : 'Complete'}
                        <Icon icon={ArrowRight02Icon} />
                      </button>
                    )}
                  </motion.div>
                ))}
            </section>
          ))}
        </div>
      </LayoutGroup>
      <p role="status" className="mt-3 text-muted-foreground">
        {message}
      </p>
      <p className="panel-label mt-2">Local example only. No messages are sent.</p>
    </div>
  );
}
