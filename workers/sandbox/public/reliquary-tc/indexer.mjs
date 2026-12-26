import { buildIndex } from './browser.mjs';
import { sampleNotes } from './notes.mjs';
const notes = sampleNotes();
const search = await buildIndex(notes);
self.onmessage = (event) => {
  if (event.origin !== '' || event.source !== null || event.ports.length || event.target !== self)
    return;
  const { data } = event;
  if (!Number.isSafeInteger(data?.id) || typeof data.query !== 'string' || data.query.length > 512)
    return;
  const query = data.query.trim();
  const paths = query
    ? [...new Set(search(query, notes.length).map((hit) => hit.path))]
    : notes.map((n) => n.path);
  self.postMessage({ id: data.id, count: paths.length, paths: paths.slice(0, 6) });
};
self.postMessage({ ready: true });
