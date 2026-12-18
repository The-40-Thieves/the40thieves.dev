import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InstallClient } from '@the40thieves/schemas';
import {
  askGuide,
  catalogSelection,
  prepareGuide,
  readyModel,
  type GuideProject,
  type Selection,
} from '../lib/guide.ts';
import { projectGlyph } from '../lib/project-glyph.ts';
import { names, Snippet } from './InstallTabs.tsx';
import '../styles/project-guide.css';

const clients = Object.keys(names) as InstallClient[];
type Props = { projects: GuideProject[]; dialog: HTMLDialogElement };

function ProjectSelect({
  label,
  list,
  project,
  exclude,
  choose,
}: {
  label: string;
  list: GuideProject[];
  project: GuideProject;
  exclude?: GuideProject;
  choose: (project: GuideProject) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={project.slug}
        onChange={(e) => {
          choose(list[e.target.selectedIndex]);
        }}
      >
        {list.map((p) => (
          <option key={p.slug} value={p.slug} disabled={p === exclude}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Details({ project: p }: { project: GuideProject }) {
  return (
    <>
      <div className="guide-name">
        <svg
          aria-hidden="true"
          viewBox="0 0 48 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="24" cy="24" r="22" strokeDasharray="1 3" />
          <path d={projectGlyph(p.slug)} />
        </svg>
        <h3>
          <a href={'/' + p.slug + '/'}>{p.name} ↗</a>
        </h3>
      </div>
      <p>{p.summary}</p>
      {p.firstTask && (
        <a className="underline underline-offset-4" href={'/' + p.slug + '/#first-task'}>
          {p.firstTask} →
        </a>
      )}
    </>
  );
}

function ProjectGuideView({ projects, dialog }: Props) {
  const [choice, setChoice] = useState<Selection>({ view: 'discover', client: 'shell' });
  const [comparison, setComparison] = useState<Extract<Selection, { view: 'compare' }>>();
  const [lastClient, setLastClient] = useState<InstallClient>('shell');
  const [canAsk, setCanAsk] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const warming = useRef<{
    controller: AbortController;
    prepared: ReturnType<typeof prepareGuide>;
    timer: number;
  } | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const client = choice.view === 'compare' ? lastClient : choice.client;
  const available = projects.filter((p) => p.install[client]);

  function discardWarmup() {
    if (!warming.current) return;
    window.clearTimeout(warming.current.timer);
    warming.current.controller.abort();
    warming.current = null;
  }

  function prepare(question: string) {
    if (pending.current) return;
    if (!question.trim() || catalogSelection(question, projects)) {
      discardWarmup();
      return;
    }
    if (warming.current) return;
    const controller = new AbortController();
    warming.current = {
      controller,
      prepared: prepareGuide(projects, controller.signal).catch(() => null),
      timer: window.setTimeout(discardWarmup, 30_000),
    };
  }

  function cancel() {
    discardWarmup();
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setMessage('');
  }

  useEffect(() => {
    void readyModel().then((model) => {
      setCanAsk(!!model);
    });
    dialog.addEventListener('close', cancel);
    return () => {
      dialog.removeEventListener('close', cancel);
      discardWarmup();
      pending.current?.abort();
    };
  }, [dialog]);

  function show(next: Selection, focus = false) {
    cancel();
    if (next.view === 'compare') setComparison(next);
    else setLastClient(next.client);
    setChoice(next);
    if (focus) requestAnimationFrame(() => results.current?.focus());
  }

  async function ask(question: string) {
    const warm = warming.current;
    if (warm) {
      window.clearTimeout(warm.timer);
      warming.current = null;
    }
    cancel();
    const controller = warm?.controller ?? new AbortController();
    pending.current = controller;
    setBusy(true);
    const timeout = window.setTimeout(() => {
      if (pending.current !== controller) return;
      cancel();
      setMessage('Local assistance timed out. Use the controls below.');
    }, 30_000); // Loading a cold on-device model can take over 12 seconds.
    try {
      const next = await askGuide(question, projects, controller.signal, warm?.prepared);
      if (controller.signal.aborted) return;
      if (next) show(next, true);
      else setMessage('Try naming a project and client, or use the controls below.');
    } catch {
      if (!controller.signal.aborted)
        setMessage('Local assistance is unavailable. Use the controls below.');
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  const setup = (project: GuideProject, selected: InstallClient) => {
    show({ view: 'setup', project, client: selected }, true);
  };
  const first = choice.view === 'setup' ? choice.project : projects[0];
  const other = projects.find((p) => p !== first);
  return (
    <>
      {canAsk && (
        <form
          className="guide-question"
          onSubmit={(e) => {
            e.preventDefault();
            const query = new FormData(e.currentTarget).get('question');
            if (typeof query === 'string' && query.trim()) void ask(query.trim());
          }}
        >
          <label>
            Ask on this device
            <input
              name="question"
              onChange={(event) => {
                prepare(event.currentTarget.value);
              }}
              type="text"
              maxLength={240}
              autoComplete="off"
              required
              placeholder="Which tools have Cursor setup?"
            />
          </label>
          <button type="submit" className="quiet-action" disabled={busy}>
            {busy ? 'Thinking…' : 'Ask'}
          </button>
        </form>
      )}
      <div role="status">{message}</div>
      <div className="guide-modes" role="group" aria-label="Guide view">
        <button
          aria-pressed={choice.view === 'discover'}
          onClick={() => {
            show({ view: 'discover', client });
          }}
        >
          By client
        </button>
        {other && (
          <button
            aria-pressed={choice.view === 'compare'}
            onClick={() => {
              show(comparison ?? { view: 'compare', left: first, right: other });
            }}
          >
            Compare
          </button>
        )}
        <button
          aria-pressed={choice.view === 'setup'}
          onClick={() => {
            show(
              choice.view === 'setup'
                ? choice
                : {
                    view: 'setup',
                    project: choice.view === 'compare' ? choice.left : (available[0] ?? first),
                    client,
                  },
            );
          }}
        >
          Setup
        </button>
      </div>
      <div
        ref={results}
        tabIndex={-1}
        className="guide-results"
        role="region"
        aria-label="Guide results"
      >
        {choice.view === 'compare' ? (
          <div className="guide-pair">
            {(['left', 'right'] as const).map((side) => {
              const project = choice[side];
              const options = clients.filter((c) => project.install[c]);
              return (
                <article key={side}>
                  <ProjectSelect
                    label={side === 'left' ? 'First project' : 'Second project'}
                    project={project}
                    list={projects}
                    exclude={choice[side === 'left' ? 'right' : 'left']}
                    choose={(p) => {
                      show({ ...choice, [side]: p });
                    }}
                  />
                  <Details project={project} />
                  <div className="guide-options">
                    {options.length ? 'Published setup' : 'No setup published'}
                  </div>
                  <div className="guide-links">
                    {options.map((c) => (
                      <button
                        key={c}
                        onClick={() => {
                          setup(project, c);
                        }}
                      >
                        {names[c]} →
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <>
            <div className="guide-controls">
              {choice.view === 'setup' && (
                <ProjectSelect
                  label="Project"
                  project={choice.project}
                  list={projects}
                  choose={(p) => {
                    show({ ...choice, project: p });
                  }}
                />
              )}
              <label>
                Client
                <select
                  value={choice.client}
                  onChange={(e) => {
                    show({ ...choice, client: clients[e.target.selectedIndex] });
                  }}
                >
                  {clients.map((c) => (
                    <option key={c} value={c}>
                      {names[c]}
                    </option>
                  ))}
                </select>
              </label>
              {choice.view === 'discover' && (
                <p role="status">
                  {available.length} of {projects.length} projects publish {names[client]} setup
                </p>
              )}
            </div>
            {choice.view === 'discover' ? (
              available.map((p) => (
                <article className="guide-row" key={p.slug}>
                  <div>
                    <Details project={p} />
                  </div>
                  <button
                    className="quiet-action"
                    aria-label={'View setup for ' + p.name}
                    onClick={() => {
                      setup(p, client);
                    }}
                  >
                    View setup →
                  </button>
                </article>
              ))
            ) : (
              <article className="guide-setup">
                <Details project={choice.project} />
                {choice.project.install[client] ? (
                  <Snippet
                    key={choice.project.slug + ':' + client}
                    client={client}
                    snippet={choice.project.install[client]}
                  />
                ) : (
                  <>
                    <p role="status">No {names[client]} setup published for this project.</p>
                    <div className="guide-links">
                      {clients
                        .filter((c) => choice.project.install[c])
                        .map((c) => (
                          <button
                            key={c}
                            onClick={() => {
                              setup(choice.project, c);
                            }}
                          >
                            Show {names[c]} instead →
                          </button>
                        ))}
                    </div>
                  </>
                )}
                <a href={choice.project.repo}>View on GitHub ↗</a>
              </article>
            )}
          </>
        )}
      </div>
    </>
  );
}

export function mountGuide(dialog: HTMLDialogElement, host: HTMLElement, projects: GuideProject[]) {
  createRoot(host).render(<ProjectGuideView projects={projects} dialog={dialog} />);
}
