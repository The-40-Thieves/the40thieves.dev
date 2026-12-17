/**
 * The org README images (P2-10): a banner and one card per listed project, rendered as
 * self-contained SVG from the same collection the pages use. GitHub proxies them through Camo,
 * so they carry no script, no external reference, no font or image fetch, and no build time
 * (the README links them by a content hash, which must only move when the content does).
 */

import { projectGlyph } from './project-glyph.ts';
export const BANNER_SIZE = { width: 1200, height: 360 } as const;
export const CARD_SIZE = { width: 1200, height: 240 } as const;

export interface CardProject {
  name: string;
  slug: string;
  tagline: string;
  claim: { text: string; measured_on: string } | null;
  release: { tag: string; published_at: string } | null;
}

export interface BannerInput {
  /** Listed project names, in site order. */
  projects: string[];
  wordmark: string;
}

const INK = '#faf4ea';
const FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const SITE = 'the40thieves.dev';

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Word-wrap `text` into at most `maxLines` lines of about `maxChars` characters; a word longer
 * than a line is cut, and a cut anywhere ends the last line with an ellipsis.
 */
export function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  let cut = false;
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (lines.length === maxLines) {
      cut = true;
      current = '';
      break;
    }
    if (word.length > maxChars) {
      lines.push(word.slice(0, maxChars));
      cut = true;
      current = '';
      break;
    }
    current = word;
  }
  if (current && lines.length < maxLines) lines.push(current);
  else if (current) cut = true;
  if (cut && lines.length > 0) {
    const last = lines[lines.length - 1] ?? '';
    lines[lines.length - 1] = `${last.replace(/[\s.,;:]+$/, '')}…`;
  }
  return lines;
}

interface TextOptions {
  x: number;
  y: number;
  size: number;
  weight?: 600 | 400;
  opacity?: number;
  anchor?: 'start' | 'end';
}

function text(content: string, options: TextOptions): string {
  const attrs = [
    `x="${String(options.x)}"`,
    `y="${String(options.y)}"`,
    `font-size="${String(options.size)}"`,
    `font-weight="${String(options.weight ?? 400)}"`,
    `fill="${INK}"`,
  ];
  if (options.opacity !== undefined) attrs.push(`fill-opacity="${String(options.opacity)}"`);
  if (options.anchor === 'end') attrs.push('text-anchor="end"');
  return `<text ${attrs.join(' ')}>${escapeXml(content)}</text>`;
}

// Layer translucent bands and ruled arcs without external SVG resources.
function glass(height: number) {
  const bands = Array.from({ length: 64 }, (_, i) => {
    const x = i * 26 - 380;
    const alpha = (
      Math.pow(Math.sin(i * 0.071), 8) * 0.14 +
      Math.pow(Math.sin(i * 0.16), 16) * 0.064
    ).toFixed(4);
    return (
      '<path d="M' +
      String(x) +
      ' 0h27l205 ' +
      String(height) +
      'h-27Z" fill="#acc2db" opacity="' +
      alpha +
      '"/>'
    );
  });
  const waves = Array.from({ length: 30 }, (_, i) => {
    const y = height + 10 + i * 3;
    return (
      '<path d="M-10 ' +
      String(y) +
      ' C340 ' +
      String(y - 90) +
      ' 628 ' +
      String(y + 123 - i * 3) +
      ' 1210 ' +
      String(y - 34) +
      '" stroke="#eac488" stroke-opacity="' +
      (i === 0 ? '0.74' : (0.11 + i * 0.009).toFixed(3)) +
      '" fill="none"/>'
    );
  });
  return [
    '<rect width="1200" height="' + String(height) + '" fill="#0c0f13"/>',
    ...bands,
    ...waves,
  ].join('');
}

export function bannerSvg(input: BannerInput): string {
  const { width, height } = BANNER_SIZE;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 1200 360" role="img">`,
    '<title>The 40 Thieves · Independent open source</title>',
    glass(height),
    '<g transform="translate(192 56) scale(.68)">' + input.wordmark + '</g>',
    '<circle cx="600" cy="213" r="4" fill="#ef4e46"/>',
    '<g font-family="monospace" font-size="20" fill="#f3d29a">',
    '<text x="48" y="270">' + String(input.projects.length) + ' repositories</text>',
    '<text x="1152" y="270" text-anchor="end">' + SITE + '</text></g></svg>',
  ].join('');
}

export function cardSvg(project: CardProject): string {
  const { width, height } = CARD_SIZE;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 1200 240" role="img" font-family="${FONT}">`,
    '<title>' + escapeXml(project.name + ': ' + project.tagline) + '</title>',
    glass(height),
    '<g transform="translate(1070 120)" fill="none" stroke="#edcb93">',
    ...Array.from(
      { length: 7 },
      (_, i) =>
        '<circle r="' + String(78 + i * 4) + '" opacity="' + (0.7 - i * 0.085).toFixed(2) + '"/>',
    ),
    '<circle r="77" fill="#10151c" stroke="none"/>',
    '<path transform="translate(-72 -72) scale(3)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" d="' +
      escapeXml(projectGlyph(project.slug)) +
      '"/>',
    '<circle cy="-78" r="5" fill="#f44a50" stroke="none"/></g>',
    text(SITE + '/' + project.slug + '/', { x: 50, y: 43, size: 18 }),
    text(project.name, {
      x: 50,
      y: 108,
      size: Math.min(52, Math.floor(1060 / project.name.length)),
      weight: 600,
    }),
    ...wrapLines(project.tagline, 65, 2).map((line, i) =>
      text(line, { x: 50, y: 149 + i * 28, size: 23 }),
    ),
  ];
  parts.push('<rect x="0" y="190" width="945" height="50" fill="#0c0f13" opacity="0.74"/>');
  if (project.claim)
    parts.push(
      text(
        'Measured ' +
          project.claim.measured_on +
          ': ' +
          (wrapLines(project.claim.text, 49, 1)[0] ?? ''),
        { x: 50, y: 215, size: 15 },
      ),
    );
  if (project.release)
    parts.push(
      text(
        'Latest ' +
          (wrapLines(project.release.tag, 16, 1)[0] ?? '') +
          ' · ' +
          project.release.published_at.slice(0, 10),
        { x: 921, y: 215, size: 16, anchor: 'end' },
      ),
    );
  parts.push('</svg>');
  return parts.join('');
}

const FORBIDDEN: { pattern: RegExp; detail: string }[] = [
  { pattern: /<script/i, detail: 'script element' },
  { pattern: /<foreignObject/i, detail: 'foreignObject element' },
  { pattern: /<image/i, detail: 'image element' },
  { pattern: /<style/i, detail: 'style element' },
  { pattern: /<a[\s>]/i, detail: 'anchor element' },
  { pattern: /<use[\s>]/i, detail: 'use element' },
  { pattern: /\shref\s*=/i, detail: 'href attribute' },
  { pattern: /xlink:href/i, detail: 'xlink:href attribute' },
  { pattern: /\son[a-z]+\s*=/i, detail: 'event handler attribute' },
  { pattern: /url\s*\(/i, detail: 'url() reference' },
  { pattern: /@import/i, detail: '@import' },
  { pattern: /https?:\/\/(?!www\.w3\.org\/2000\/svg")/i, detail: 'external URL' },
];

/** Everything in `svg` that would fetch, run or link; empty for a self-contained image. */
export function svgViolations(svg: string): string[] {
  return FORBIDDEN.filter(({ pattern }) => pattern.test(svg)).map(({ detail }) => detail);
}
