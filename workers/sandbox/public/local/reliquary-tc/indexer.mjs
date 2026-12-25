import { buildIndex } from './search.mjs';
const names = [
  'Café terrace',
  'Juniper pass',
  'Granite ford',
  'North observatory',
  'Silver creek',
  'Old quarry',
  'Orchard road',
  'Copper lake',
];
const readings = [
  'Sunrise above the western ridge',
  'Snow on the upper trail',
  'Light rain near the shelter',
  'Clear skies at dusk',
  'Footbridge closed for repairs',
];
const notes = Array.from({ length: 200 }, (_, i) => {
  const id = String(i + 1).padStart(3, '0');
  return {
    path: names[i % names.length] + ' ' + id + '.md',
    body:
      '# Field log ' +
      id +
      '\n## Observation\n' +
      readings[i % readings.length] +
      '. Marker signal' +
      id +
      '.',
  };
});
const start = performance.now();
const search = await buildIndex(notes);
self.onmessage = ({ data }) => {
  if (typeof data !== 'string' || data.length > 100) return;
  const hits = search(data, 200);
  postMessage({ hits: hits.slice(0, 5), total: hits.length });
};
postMessage({ ready: true, elapsed: Math.round(performance.now() - start) });
