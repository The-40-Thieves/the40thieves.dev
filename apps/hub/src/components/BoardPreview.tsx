import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, RotateCcw } from 'lucide-react';

const lanes = ['Ready', 'In progress', 'Done'];
const initial = [
  { id: 'search', task: 'Add vault search', agent: 'Codex', lane: 0 },
  { id: 'notes', task: 'Review linked notes', agent: 'Claude Code', lane: 1 },
  { id: 'test', task: 'Verify import', agent: 'Cursor', lane: 2 },
];
export default function BoardPreview() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  const [cards, setCards] = useState(initial);
  const [message, setMessage] = useState('Move a sample task to see its handoff.');
  const animate = useReducedMotion() === false && cards !== initial;
  return (
    <div className="tool-panel">
      <div className="panel-head">
        <strong>Caravanserai preview</strong>
        <button
          disabled={!ready}
          className="quiet-action flex items-center gap-2"
          onClick={() => {
            setCards(initial);
            setMessage('Preview reset.');
          }}
        >
          <RotateCcw size={15} aria-hidden />
          Reset
        </button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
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
                  className="mb-2 rounded-md border border-border bg-paper p-4"
                  initial={animate ? { opacity: 0.5, x: -6 } : false}
                  animate={animate ? { opacity: 1, x: 0 } : undefined}
                  transition={{ duration: 0.16 }}
                >
                  <strong>{card.task}</strong>
                  <div className="mt-2 text-accent">{card.agent}</div>
                  {i < 2 && (
                    <button
                      disabled={!ready}
                      type="button"
                      className="quiet-action mt-3 flex items-center gap-2"
                      aria-label={(i === 0 ? 'Start ' : 'Complete ') + card.task}
                      onClick={() => {
                        setCards((previous) =>
                          previous.map((item) =>
                            item.id === card.id ? { ...item, lane: i + 1 } : item,
                          ),
                        );
                        setMessage(
                          card.agent + (i === 0 ? ' started “' : ' completed “') + card.task + '”.',
                        );
                      }}
                    >
                      {i === 0 ? 'Start' : 'Complete'}
                      <ArrowRight aria-hidden size={14} />
                    </button>
                  )}
                </motion.div>
              ))}
          </section>
        ))}
      </div>
      <p role="status" className="mt-3 text-muted-foreground">
        {message}
      </p>
      <p className="panel-label mt-2">Local example only. No messages are sent.</p>
    </div>
  );
}
