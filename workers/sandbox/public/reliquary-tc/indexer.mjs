import { buildIndex } from './browser.mjs';
import { sampleNotes } from './notes.mjs';
const notes = sampleNotes();
const search = await buildIndex(notes);
self.onmessage = ({ data }) => {
  const query = data.query.trim();
  const paths = query
    ? [...new Set(search(query, notes.length).map((hit) => hit.path))]
    : notes.map((n) => n.path);
  self.postMessage({ id: data.id, count: paths.length, paths: paths.slice(0, 6) });
};
self.postMessage({ ready: true });
