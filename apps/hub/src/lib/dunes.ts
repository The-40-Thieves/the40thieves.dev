// Forty cuts fan out from a single crest. Move the control points individually
// so the lines bunch up in the shade and open out along the slopes.
const crest = [
  0, 162, 160, 201, 275, 260, 520, 202, 650, 171, 717, 145, 831, 149, 920, 152, 983, 212, 1155, 186,
  1327, 160, 1430, 83, 1600, 94,
];
const foot = [
  0, 242, 207, 331, 300, 262, 554, 261, 711, 259, 867, 318, 957, 284, 1126, 218, 1074, 262, 1244,
  277, 1414, 292, 1444, 218, 1600, 192,
];
export function cut(fraction: number) {
  const coords = crest.map((v, i) => Math.round(v + (foot[i] - v) * fraction));
  return 'M' + coords.slice(0, 2).join(' ') + 'C' + coords.slice(2).join(' ');
}

export function engravedLines() {
  return Array.from({ length: 40 }, (_, i) => cut((i / 40) ** 1.12)).join('');
}
