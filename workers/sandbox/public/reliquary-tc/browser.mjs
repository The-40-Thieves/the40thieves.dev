// Reliquary-TC f8fda712d90172cfe572a48a22f5daa3172ba1d9, Apache-2.0.
// Bundled with Bun 1.4.4 and formatted for this site. See public/reliquary/.
// packages/server/src/search/frontmatter-context.ts
function truncateWords(text, limit) {
  if (limit <= 0) return '';
  if (text.length <= limit) return text;
  const prefix = text.slice(0, limit);
  if (/\s/.test(text[limit] ?? '')) return prefix.trimEnd();
  const boundary = prefix.lastIndexOf(' ');
  return boundary < 0 ? '' : prefix.slice(0, boundary).trimEnd();
}

// packages/server/src/search/chunk-core.ts
// Local change: match closing fence length and reject trailing non-whitespace.
var DEFAULT_CHUNK_TOKENS = 512;
function estimateTokens(text) {
  return Math.ceil(text.trim().length / 4);
}
function splitSections(body) {
  const lines = body.split(/\r?\n/);
  const stack = [];
  let current = { headings: [], lines: [] };
  const sections = [current];
  let inFence = false;
  let fenceMarker = '';
  for (const line of lines) {
    const fence = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence) {
      const marker = fence[1] ?? '```';
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker.startsWith(fenceMarker) && line.trim() === marker) {
        inFence = false;
        fenceMarker = '';
      }
      current.lines.push(line);
      continue;
    }
    const h = inFence ? null : /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) {
      const level = (h[1] ?? '#').length;
      const text = (h[2] ?? '').trim();
      while (stack.length > 0 && (stack[stack.length - 1]?.level ?? 0) >= level) stack.pop();
      stack.push({ level, text });
      current = { headings: stack.map((s) => s.text), lines: [] };
      sections.push(current);
    } else {
      current.lines.push(line);
    }
  }
  return sections;
}
function hardSplit(text, maxTokens) {
  const maxChars = maxTokens * 4;
  const out = [];
  for (let i = 0; i < text.length; i += maxChars) out.push(text.slice(i, i + maxChars));
  return out;
}
function splitByBudget(text, maxTokens) {
  const paras = text.split(/\n{2,}/);
  const out = [];
  let buf = [];
  let bufTokens = 0;
  const flush = () => {
    if (buf.length > 0) {
      out.push(
        buf.join(`

`),
      );
      buf = [];
      bufTokens = 0;
    }
  };
  for (const para of paras) {
    const t = estimateTokens(para);
    if (t > maxTokens) {
      flush();
      for (const piece of hardSplit(para, maxTokens)) out.push(piece);
      continue;
    }
    if (bufTokens + t > maxTokens) flush();
    buf.push(para);
    bufTokens += t;
  }
  flush();
  return out.length > 0 ? out : [text];
}
function makeChunk(index, headings, content) {
  return {
    index,
    headings,
    content,
    tokenCount: estimateTokens(content),
  };
}
function enrichChunkText(path, headings, content, frontmatterHeader = '', maxHeaderChars = 600) {
  const base = path.split(/[/\\]/).pop() ?? path;
  const title = base.replace(/\.md$/i, '');
  const crumb = headings.length > 0 ? ` — ${headings.join(' — ')}` : '';
  if (!frontmatterHeader)
    return `${title}${crumb}

${content}`;
  const context = truncateWords(`${title}${crumb}`, maxHeaderChars);
  const lines = [];
  let remaining = maxHeaderChars - context.length;
  for (const line of frontmatterHeader.split(`
`)) {
    const bounded = truncateWords(line, remaining - 1);
    if (!bounded || /:\s*$/.test(bounded)) continue;
    lines.push(bounded);
    remaining -= bounded.length + 1;
  }
  return `${[...lines, context].filter(Boolean).join(`
`)}

${content}`;
}
function splitNote(body, opts = {}) {
  const maxTokens = opts.maxTokens ?? DEFAULT_CHUNK_TOKENS;
  const sections = splitSections(body);
  const chunks = [];
  sections.forEach((section, sectionIdx) => {
    const text = section.lines
      .join(
        `
`,
      )
      .trim();
    if (text === '') return;
    if (estimateTokens(text) <= maxTokens) {
      chunks.push(makeChunk(`${sectionIdx}`, section.headings, text));
    } else {
      for (const [i, part] of splitByBudget(text, maxTokens).entries()) {
        chunks.push(makeChunk(`${sectionIdx}.${i}`, section.headings, part));
      }
    }
  });
  return chunks;
}

// packages/server/src/util/tokenize.ts
function jsTokenize(text) {
  const out = [];
  for (const t of text.split(/[^\p{Alphabetic}\p{N}]+/u)) {
    if (t.length > 0) out.push(t.toLowerCase());
  }
  return out;
}

// packages/server/src/browser/index.ts
async function browserChunks(body) {
  const encoder = new TextEncoder();
  return Promise.all(
    splitNote(body).map(async (chunk) => {
      const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(chunk.content));
      const contentHash = Array.from(new Uint8Array(bytes), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('');
      return { ...chunk, contentHash };
    }),
  );
}
async function buildIndex(notes) {
  const rows = [];
  const index = new Map();
  let total = 0;
  for (const note of notes) {
    for (const chunk of await browserChunks(note.body)) {
      const tokens = jsTokenize(enrichChunkText(note.path, chunk.headings, chunk.content));
      const id = rows.length;
      rows.push({ path: note.path, chunk, length: tokens.length });
      total += tokens.length;
      for (const token of tokens) {
        let posting = index.get(token);
        if (!posting) {
          posting = new Map();
          index.set(token, posting);
        }
        posting.set(id, (posting.get(id) ?? 0) + 1);
      }
    }
  }
  function rowAt(id) {
    const row = rows[id];
    if (!row) throw new Error('Unknown posting in the browser index');
    return row;
  }
  return (query, limit = 10) => {
    const scores = new Map();
    for (const term of new Set(jsTokenize(query))) {
      const posting = index.get(term);
      if (!posting) continue;
      const idf = Math.max(
        0.000001,
        Math.log((rows.length - posting.size + 0.5) / (posting.size + 0.5)),
      );
      for (const [id, tf] of posting) {
        const length = (rowAt(id).length * rows.length) / total;
        scores.set(
          id,
          (scores.get(id) ?? 0) + (idf * tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * length)),
        );
      }
    }
    return [...scores]
      .sort(([a, x], [b, y]) => y - x || a - b)
      .slice(0, Math.max(0, limit))
      .map(([id, score]) => ({ ...rowAt(id), score }));
  };
}
export { browserChunks, buildIndex, enrichChunkText, jsTokenize };
