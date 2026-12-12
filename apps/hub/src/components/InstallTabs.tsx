import { useEffect, useState } from 'react';
import type { InstallClient } from '@the40thieves/schemas';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui/tabs';

type Install = { client: InstallClient; snippet: string };
const names: Record<InstallClient, string> = {
  shell: 'Shell',
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  vscode: 'VS Code',
};

function Snippet({ client, snippet, ready = true }: Install & { ready?: boolean }) {
  const [feedback, setFeedback] = useState('Copy');
  useEffect(() => {
    if (feedback === 'Copy') return;
    const timer = window.setTimeout(() => {
      setFeedback('Copy');
    }, 1500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [feedback]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setFeedback('Copied');
    } catch {
      setFeedback('Copy failed');
    }
  }
  return (
    <div data-snippet={client}>
      <div className="panel-actions">
        <span className="panel-label">{names[client]}</span>
        <button
          hidden={!ready}
          className="quiet-action"
          type="button"
          data-copy={'install-' + client}
          aria-live="polite"
          aria-describedby={'install-' + client}
          onClick={() => void copy()}
        >
          {feedback}
        </button>
      </div>
      <pre tabIndex={0}>
        <code id={'install-' + client}>{snippet}</code>
      </pre>
    </div>
  );
}

export default function InstallTabs({ installs }: { installs: Install[] }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  // Keep every command readable in the initial HTML, including without JavaScript.
  return (
    <div className="install-set">
      {!ready ? (
        installs.map((install) => <Snippet key={install.client} {...install} ready={false} />)
      ) : installs.length === 1 ? (
        <Snippet {...installs[0]} />
      ) : (
        <Tabs defaultValue={installs[0].client}>
          <TabsList aria-label="Install client">
            {installs.map(({ client }) => (
              <TabsTrigger key={client} value={client}>
                {names[client]}
              </TabsTrigger>
            ))}
          </TabsList>
          {installs.map((install) => (
            <TabsContent key={install.client} value={install.client}>
              <Snippet {...install} />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
