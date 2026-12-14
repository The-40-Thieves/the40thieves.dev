/** Read the first usable canonical link without joining adjacent or incomplete tags. */
export function canonicalHref(html: string): string | undefined {
  const start = /<link(?=\s)/gi;
  // Sticky matching consumes one attribute or the closing bracket at the current position.
  // Quoted values may contain brackets. A bare value can contain an embedded apostrophe.
  const token = /\s*\/?>|\s+([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>][^\s<>]*)))?/y;
  while (start.test(html)) {
    let rel: string | undefined;
    let href: string | undefined;
    token.lastIndex = start.lastIndex;
    for (let match = token.exec(html); match; match = token.exec(html)) {
      start.lastIndex = token.lastIndex;
      const [, name, doubleQuoted, singleQuoted, bare] = match;
      if (!name) {
        if (href && rel?.toLowerCase().split(/\s+/).includes('canonical')) return href;
        break;
      }
      // HTML keeps the first occurrence, even when it is empty.
      const value = doubleQuoted ?? singleQuoted ?? bare ?? '';
      if (name.toLowerCase() === 'rel') rel ??= value;
      if (name.toLowerCase() === 'href') href ??= value.trim();
    }
  }
  return undefined;
}
