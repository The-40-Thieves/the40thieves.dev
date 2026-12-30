// All marks share the same outer scale, ink and registration point.
const glyphs = new Map([
  ['aetheris-rs', 'M9 24h7l4-10 6 21 4-11h9'],
  [
    'agent-graph',
    'M16 12v24m0-11q15 0 15-10 M13 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M28 13a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M13 36a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  ],
  ['alexandria-mcp', 'M24 18Q17 13 10 15v17q7-2 14 3 7-5 14-3V15q-7-2-14 3v17'],
  ['audio-forge', 'M10 21v6m5-11v16m5-20v24m5-18v12m5-16v20m5-14v8'],
  ['caravanserai', 'M11 14h26v20H11z M20 14v20m8-20v20M14 18h3m6 4h2m6 4h3'],
  ['codecalc', 'M18 16l-8 8 8 8m12-16 8 8-8 8m-8 3 4-22'],
  ['deepmind-math-ds', 'M11 14h24v5m0 10v5H11l12-10z'],
  ['github', 'M10 14h28v20H10z M16 20l5 4-5 4m9 0h7'],
  ['scoop-bucket', 'M12 18h24l-4 18H16zM16 18a8 8 0 0 1 16 0M19 23l5 4-5 4m7 0h4'],
  ['homebrew-tap', 'M11 17l13-6 13 6v14l-13 6-13-6zM11 17l13 6 13-6M24 23v14M17 14l13 6'],
  ['own-the-house', 'M10 23l14-12 14 12m-24-3v15h20V20M21 35v-9h6v9'],
  ['morgiana', 'M17 16l-8 8 8 8m14-16 8 8-8 8M27 11l-6 26'],
  ['specter', 'M11 12h20v24H11zM17 18h8m-8 6h5m-5 6h8M31 17h6v14h-6'],
  ['reliquary-tc', 'M24 10a14 14 0 1 0 .01 0M24 15a9 9 0 1 0 .01 0M24 10v8m-3 6h6m-3-3v6'],
  [
    'suavecitos-soundboost-ai-toolkit',
    'M15 12v8m0 6v10m9-24v14m0 6v4m9-24v4m0 6v14M12 20h6v6h-6zM21 26h6v6h-6zM30 16h6v6h-6z',
  ],
  ['the40thieves-dev', 'M11 13h26v22H11zM11 20h26m-18 0v15'],
]);

export function projectGlyph(slug: string): string {
  return glyphs.get(slug) ?? 'M12 12h24v24H12z M17 12v24';
}
