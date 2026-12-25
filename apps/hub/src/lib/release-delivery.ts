import { origin, MailRejected, InvalidMail } from './subscriptions.ts';

export interface PublishedRelease {
  tag: string;
  published_at: string;
  url: string;
}
export type Pending = {
  attempt: number;
  recipient: string;
  unsubscribe: string;
  version: string;
  link: string;
};
export interface DeliveryQueue {
  page: (cursor: string | null) => Promise<string[]>;
  claim: (id: string, lease: string) => Promise<Pending | null>;
  refused: (id: string, attempt: number, invalid: boolean) => Promise<void>;
  delivered: (id: string) => Promise<void>;
}

// Only replay attempt-scoped database operations. Never replay the provider call here.
async function retryWrite<T>(write: () => Promise<T>) {
  try {
    return await write();
  } catch {
    return write();
  }
}

// Use a cursor even on failed attempts. One undeliverable address must not starve later pages.
export async function drain(
  queue: DeliveryQueue,
  send: (id: string, member: Pending) => Promise<void>,
) {
  let cursor: string | null = null;
  let failed = 0;
  for (;;) {
    const ids: string[] = await queue.page(cursor);
    if (!ids.length) return failed;
    for (const id of ids) {
      cursor = id;
      try {
        const lease = crypto.randomUUID();
        const membership = await retryWrite(() => queue.claim(id, lease));
        if (!membership) continue;
        try {
          await send(id, membership);
        } catch (error) {
          if (error instanceof MailRejected)
            await retryWrite(() =>
              queue.refused(id, membership.attempt, error instanceof InvalidMail),
            );
          throw error;
        }
        await retryWrite(() => queue.delivered(id));
      } catch {
        failed++;
      }
    }
  }
}
export function unsubscribeLink(id: string) {
  return origin + '/subscription?action=stop#' + id;
}

type HistoryItem = {
  draft: boolean;
  prerelease: boolean;
  tag_name: string;
  html_url: string;
  published_at: string | null;
};
export async function* releaseHistory(repo: string): AsyncGenerator<PublishedRelease> {
  const match = /^https:\/\/github\.com\/The-40-Thieves\/([a-zA-Z0-9_.-]+)$/.exec(repo);
  if (!match || match[1] === '.' || match[1] === '..') throw Error('Unexpected project repository');
  for (let page = 1; ; page++) {
    const response = await fetch(
      'https://api.github.com/repos/The-40-Thieves/' +
        match[1] +
        '/releases?per_page=100&page=' +
        String(page),
      {
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: {
          'User-Agent': 'the40thieves-release-mail',
          Accept: 'application/vnd.github+json',
        },
      },
    );
    if (!response.ok) throw Error('Release history unavailable');
    const items = await response.json<HistoryItem[]>();
    for (const item of items) {
      if (!item.draft && !item.prerelease && item.published_at)
        yield { tag: item.tag_name, url: item.html_url, published_at: item.published_at };
    }
    if (items.length < 100) return;
  }
}
