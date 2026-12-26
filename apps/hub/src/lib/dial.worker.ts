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

self.addEventListener('message', (event: MessageEvent<{ id: number; query: string }>) => {
  const { id, query } = event.data;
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
      worker.postMessage({ failed: true });
    });
});
