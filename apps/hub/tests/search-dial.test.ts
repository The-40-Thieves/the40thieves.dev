import { expect, test } from 'vitest';
import { sampleNotes } from '../src/lib/dial-notes';
import { buildIndex } from '../src/vendor/reliquary/browser.mjs';

test('the 200 engraved divisions correspond to individually searchable Markdown notes', async () => {
  const notes = sampleNotes();
  expect(new Set(notes.map((n) => n.path)).size).toBe(200);
  const search = await buildIndex(notes);
  for (const note of notes) {
    expect(search(note.title + ' ' + note.path.split('/')[0], 1)[0]?.path).toBe(note.path);
  }
  expect(search('alder', 200)).toHaveLength(20);
  expect(search('DePloy', 200)).toHaveLength(20);
  expect(search('offline offline', 200)).toHaveLength(40);
  expect(search('guide', 200)).toHaveLength(60);
  expect(search('noSuchToken')).toEqual([]);
});
