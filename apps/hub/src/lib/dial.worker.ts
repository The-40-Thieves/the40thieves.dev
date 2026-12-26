import { buildIndex } from '../vendor/reliquary/browser.mjs';
import { sampleNotes } from './dial-notes';

const notes = sampleNotes();
const byPath = new Map(notes.map((note) => [note.path, note]));
const index = buildIndex(notes);
const worker = self as unknown as { postMessage(value: unknown): void };
index
  .then(() => {
    worker.postMessage({ ready: true, total: notes.length });
  })
  .catch(() => {
    worker.postMessage({ failed: true });
  });

self.addEventListener('message', (event: MessageEvent<{ id: number; query: string } | null>) => {
  // A dedicated worker normally receives an empty origin from its owner.
  if (event.origin !== '' && event.origin !== self.location.origin) return;
  const message = event.data;
  if (
    !message ||
    !Number.isSafeInteger(message.id) ||
    typeof message.query !== 'string' ||
    message.query.length > 100
  )
    return;
  const { id, query } = message;
  void index
    .then((search) => {
      // The engine ranks chunks. Count each document once and retain its highest rank.
      const paths = query
        ? [...new Set(search(query, notes.length).map((hit) => hit.path))]
        : [...byPath.keys()];
      const matches = paths.map((path) => {
        const note = byPath.get(path);
        if (!note) throw new Error('Unknown note');
        return { path, title: note.title, text: note.text };
      });
      worker.postMessage({ id, matches });
    })
    .catch(() => {
      worker.postMessage({ id, failed: true });
    });
});
