import { useEffect, useRef, useState } from 'react';

import type { prepareSignIn } from '../lib/try/openrouter.ts';
import { buttonVariants } from './ui/button';

export default function OpenRouterSignIn({ onKey }: { onKey: (value: string) => void }) {
  const [start, setStart] = useState<Awaited<ReturnType<typeof prepareSignIn>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    if (typeof BroadcastChannel === 'undefined') {
      setMessage('Sign-in needs browser tab sharing. Paste your OpenRouter key instead.');
    } else {
      void import('../lib/try/openrouter.ts')
        .then(({ prepareSignIn }) => prepareSignIn())
        .then((begin) => {
          if (!controller.signal.aborted) setStart(() => begin);
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setMessage('Sign-in is unavailable here. Paste your OpenRouter key instead.');
        });
    }
    return () => {
      controller.abort();
    };
  }, [attempt]);

  function reset(note: string) {
    active.current?.abort();
    setStart(null);
    setMessage(note);
    setWaiting(false);
    setAttempt((value) => value + 1);
  }

  async function connect() {
    const controller = active.current;
    if (!start || !controller || waiting) return;
    setMessage('');
    setWaiting(true);
    const timer = window.setTimeout(() => {
      reset('Sign-in expired. Please try again.');
    }, 5 * 60_000);
    controller.signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
      },
      { once: true },
    );
    try {
      const key = await start(controller.signal);
      if (!controller.signal.aborted) onKey(key);
    } catch {
      if (!controller.signal.aborted)
        reset('Could not connect. Allow a new tab and try again, or paste your key.');
    } finally {
      window.clearTimeout(timer);
    }
  }

  return (
    <div className="sm:col-span-2 text-sm">
      <button
        className={buttonVariants({ size: 'lg', class: 'hero-action button-primary' })}
        type="button"
        disabled={!start}
        onClick={() => {
          if (waiting) reset('Sign-in cancelled.');
          else void connect();
        }}
      >
        {waiting ? 'Cancel sign-in' : 'Sign in with OpenRouter'}
      </button>
      <p className="mt-2 text-muted-foreground" role="status">
        {message ||
          (waiting
            ? 'Keep this tab open and authorize in the new tab. If it didn’t open, allow pop-ups and retry.'
            : 'Authorize a key in a new tab or paste one below. Asking for an answer may use your OpenRouter credits.')}
      </p>
    </div>
  );
}
