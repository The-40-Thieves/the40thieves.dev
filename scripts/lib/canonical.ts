/** Read complete link or meta tags without joining adjacent or incomplete tags. */
function* attributes(html: string, tag: 'link' | 'meta') {
  const start = /<!--|<(script|style|title|textarea|\/?template|link|meta)(?=[\s>])/gi;
  let templates = 0;
  // Sticky matching consumes one attribute or the closing bracket at the current position.
  // Quoted values may contain brackets. A bare value can contain an embedded apostrophe.
  const token = /\s*\/?>|\s+([^\s=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>][^\s<>]*)))?/y;
  for (let open = start.exec(html); open; open = start.exec(html)) {
    const name = open[1]?.toLowerCase();
    if (name === 'template' || name === '/template') {
      templates = Math.max(0, templates + (name === 'template' ? 1 : -1));
      continue;
    }
    if (!name || (name !== 'link' && name !== 'meta')) {
      // Skip raw text in one pass, even for incomplete or repeated openings.
      const end = name ? new RegExp('</' + name + '\\s*>', 'gi') : /-->/g;
      end.lastIndex = start.lastIndex;
      if (!end.test(html)) return;
      start.lastIndex = end.lastIndex;
      continue;
    }
    const attrs = new Map<string, string>();
    token.lastIndex = start.lastIndex;
    for (let match = token.exec(html); match; match = token.exec(html)) {
      start.lastIndex = token.lastIndex;
      const [, key, doubleQuoted, singleQuoted, bare] = match;
      if (!key) {
        if (!templates && name === tag) yield attrs;
        break;
      }
      // HTML keeps the first occurrence, even when it is empty.
      const value = doubleQuoted ?? singleQuoted ?? bare ?? '';
      if (!attrs.has(key.toLowerCase())) attrs.set(key.toLowerCase(), value.trim());
    }
  }
}

export function canonicalHref(html: string): string | undefined {
  for (const attrs of attributes(html, 'link')) {
    const href = attrs.get('href');
    if (href && attrs.get('rel')?.toLowerCase().split(/\s+/).includes('canonical')) return href;
  }
  return undefined;
}

export function blocksGoogle(html: string, header: string | null) {
  const blocked = (s: string) => /(?:^|[\s,])(?:noindex|none)(?:$|[\s,])/i.test(s);
  for (const attrs of attributes(html, 'meta')) {
    if (
      /^(?:robots|googlebot)$/i.test(attrs.get('name') ?? '') &&
      blocked(attrs.get('content') ?? '')
    )
      return true;
  }
  let applies = true;
  for (const part of header?.split(',') ?? []) {
    let directive = part.trim();
    const prefix = /^([\w*-]+)\s*:\s*/.exec(directive);
    // A crawler scopes the following list. Value-bearing rules don't change that scope.
    if (prefix?.[1]) {
      if (
        /^(?:max-snippet|max-image-preview|max-video-preview|unavailable_after)$/i.test(prefix[1])
      )
        continue;
      applies = /^(?:googlebot|\*)$/i.test(prefix[1]);
      directive = directive.slice(prefix[0].length);
    }
    if (applies && blocked(directive)) return true;
  }
  return false;
}
