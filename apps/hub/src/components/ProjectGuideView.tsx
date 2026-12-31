import { ArrowRight02Icon, ArrowUpRight01Icon } from '@hugeicons/core-free-icons';
import { Icon } from './ui/Icon';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InstallClient } from '@the40thieves/schemas';
import { scopeFor, type Citation } from '@the40thieves/manifest/evidence';
import { searchGuides } from '../lib/guide-search.ts';
import {
  askGuide,
  catalogSelection,
  highlightEvidence,
  prepareGuide,
  readyModel,
  type GuideProject,
  type Selection,
} from '../lib/guide.ts';
import { projectGlyph } from '../lib/project-glyph.ts';
import { names, Snippet } from './InstallTabs.tsx';
import '../styles/project-guide.css';

const releaseQuestion = /\b(?:releases?|latest version|current version)\b/i;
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
          <a href={'/' + p.slug + '/'}>
            {p.name} <Icon icon={ArrowUpRight01Icon} />
          </a>
        </h3>
      </div>
      <p>{p.summary}</p>
      {p.release && (
        <a href={p.release.url}>
          Release {p.release.tag} <Icon icon={ArrowUpRight01Icon} />
        </a>
      )}
      {p.firstTask && (
        <a className="underline underline-offset-4" href={'/' + p.slug + '/#first-task'}>
          {p.firstTask} <Icon icon={ArrowRight02Icon} />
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
  const [answer, setAnswer] = useState<{
    hits: Citation[];
    links: GuideProject[];
    release?: boolean;
    quote?: { href: string; text: string };
  }>();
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
    if (
      !canAsk ||
      !question.trim() ||
      releaseQuestion.test(question) ||
      catalogSelection(question, projects)
    ) {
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
    setAnswer(undefined);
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
    let cited = false;
    const timeout = window.setTimeout(() => {
      if (pending.current !== controller) return;
      controller.abort();
      pending.current = null;
      setBusy(false);
      if (!cited) setMessage('Local assistance timed out. Use the controls below.');
    }, 30_000); // Loading a cold on-device model can take over 12 seconds.
    try {
      const { slugs } = scopeFor(question, projects);
      const links = projects.filter((p) => slugs.includes(p.slug));
      const release = releaseQuestion.test(question);
      const catalog =
        /\b(?:compare|versus|setup|configure|configuring|install|installation)\b|\bvs\.? (?!code\b)|^(?:show|list|find|i need)\b.*\b(?:clients?|cursor|vs code|vscode|claude code|shell)\b/i.test(
          question,
        );
      if (!catalogSelection(question, projects) && (release || !catalog || !canAsk)) {
        const hits = release ? [] : await searchGuides(question, projects, controller.signal);
        if (controller.signal.aborted) return;
        cited = hits.length > 0;
        setAnswer({ hits, links, release });
        requestAnimationFrame(() => results.current?.focus());
        if (!hits.length || !canAsk) {
          controller.abort();
          return;
        }
        try {
          const quote = await highlightEvidence(
            question,
            hits,
            warm?.prepared ?? prepareGuide(projects, controller.signal),
            controller.signal,
          );
          if (quote && pending.current === controller) setAnswer({ hits, links, quote });
        } catch {
          /* Keep the published excerpts if local inference fails. */
        }
        return;
      }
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
      <form
        className="guide-question"
        onSubmit={(e) => {
          e.preventDefault();
          const query = new FormData(e.currentTarget).get('question');
          if (typeof query === 'string' && query.trim()) void ask(query.trim());
        }}
      >
        <label>
          {canAsk ? 'Ask on this device' : 'Search published guides'}
          <input
            name="question"
            onChange={(event) => {
              if (pending.current) cancel();
              prepare(event.currentTarget.value);
            }}
            type="text"
            maxLength={240}
            autoComplete="off"
            required
            placeholder="Install Agent Graph"
          />
        </label>
        <button type="submit" className="quiet-action" disabled={busy}>
          {busy ? 'Thinking…' : 'Ask'}
        </button>
      </form>
      <div role="status">{message}</div>
      <div className="guide-modes" role="group" aria-label="Guide view">
        <button
          aria-pressed={!answer && choice.view === 'discover'}
          onClick={() => {
            show({ view: 'discover', client });
          }}
        >
          By client
        </button>
        {other && (
          <button
            aria-pressed={!answer && choice.view === 'compare'}
            onClick={() => {
              show(comparison ?? { view: 'compare', left: first, right: other });
            }}
          >
            Compare
          </button>
        )}
        <button
          aria-pressed={!answer && choice.view === 'setup'}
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
        {answer ? (
          <div className="guide-evidence">
            <h3>{answer.release ? 'Published releases' : 'Published guides'}</h3>
            {answer.hits.length === 0 && (
              <>
                {(!answer.release || !answer.links.length) && (
                  <p>
                    I couldn’t verify that from the published guides. Try a project name and a more
                    specific term.
                  </p>
                )}
                {answer.links.map((p) => (
                  <p key={p.slug}>
                    {answer.release && p.release ? (
                      <a href={p.release.url}>
                        {p.name} · {p.release.tag} <Icon icon={ArrowUpRight01Icon} />
                      </a>
                    ) : (
                      <a href={'/' + p.slug + '/'}>
                        {p.name}
                        {answer.release ? ' · No release listed' : ''}{' '}
                        <Icon icon={ArrowRight02Icon} />
                      </a>
                    )}
                  </p>
                ))}
              </>
            )}
            {answer.hits.map((h) => (
              <article key={h.href}>
                <a href={h.href}>
                  {h.title}
                  {h.heading !== h.title ? ' · ' + h.heading : ''}{' '}
                  <Icon icon={ArrowUpRight01Icon} />
                </a>
                <p>{answer.quote?.href === h.href ? <mark>{answer.quote.text}</mark> : h.text}</p>
                <small>
                  {h.id} · revision {h.revision.slice(0, 10)}
                </small>
              </article>
            ))}
          </div>
        ) : choice.view === 'compare' ? (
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
                        {names[c]} <Icon icon={ArrowRight02Icon} />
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
                    View setup <Icon icon={ArrowRight02Icon} />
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
                            Show {names[c]} instead <Icon icon={ArrowRight02Icon} />
                          </button>
                        ))}
                    </div>
                  </>
                )}
                <a href={choice.project.repo}>
                  View on GitHub <Icon icon={ArrowUpRight01Icon} />
                </a>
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
