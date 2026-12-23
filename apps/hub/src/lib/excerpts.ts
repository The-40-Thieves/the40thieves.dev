import {
  catalogRevision,
  digest,
  guideBodies,
  type PublishedGuide,
} from '@the40thieves/manifest/publication';
import type { Passage } from '@the40thieves/manifest/evidence';

function plain(line: string) {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/[*\x60]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extract prose from an already verified public feed. Never execute or render MDX. */
export function excerpts(body: string, title: string) {
  let heading = title.slice(0, 140),
    fence = '',
    paragraph = '';
  const result: Passage[] = [];
  function flush() {
    let rest = paragraph.trim();
    paragraph = '';
    while (rest.length && result.length < 120) {
      const end = rest.length <= 360 ? rest.length : rest.lastIndexOf(' ', 360);
      if (end < 1) break;
      const text = rest.slice(0, end);
      if (text.length >= 16) result.push({ heading, text });
      rest = rest.slice(end).trimStart();
    }
  }
  for (const raw of body.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const line = raw.trim();
    const block = /^(\x60{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (block?.startsWith(fence) && block === line) fence = '';
      continue;
    }
    if (block) {
      flush();
      fence = block;
      continue;
    }
    const h = /^#{1,6}\s+(.+)$/.exec(line);
    if (h) {
      flush();
      heading = plain(h[1]).slice(0, 140);
      continue;
    }
    if (!line || /^(?:<|\||---|import |export |\{|\$ )/.test(line)) {
      flush();
      continue;
    }
    if (/^[-+*] /.test(line)) flush();
    paragraph += ' ' + plain(line.replace(/^[-+*] /, ''));
  }
  flush();
  return result;
}

export function verifiedExcerpts(pages: PublishedGuide[], full: string) {
  const bodies = guideBodies(full);
  return pages.flatMap((p) => {
    const body = bodies.get(p.id);
    if (!body) return [];
    const bodyRevision = digest(body);
    if (
      (p.catalogNames ? catalogRevision(bodyRevision, p.catalogNames) : bodyRevision) !== p.revision
    )
      return [];
    const passages = excerpts(body, p.title);
    const { id, title, href, revision } = p;
    return passages.length ? [{ id, title, href, revision, passages }] : [];
  });
}
