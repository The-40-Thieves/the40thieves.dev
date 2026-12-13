// A new opening bracket ends a malformed candidate. A quoted '>' is part of its value.
const linkTag = /<link(?=\s)(?:[^<>"']|"[^"<]*"|'[^'<]*')*>/gi;
const attribute = /\s([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g;

/** Inspect complete link tags without borrowing a URL from another tag. */
export function canonicalHref(html: string): string | undefined {
  for (const [tag] of html.matchAll(linkTag)) {
    let canonical = false;
    let href: string | undefined;
    for (const [, name, doubleQuoted, singleQuoted, bare] of tag.matchAll(attribute)) {
      const value = doubleQuoted ?? singleQuoted ?? bare;
      if (name?.toLowerCase() === 'rel') {
        canonical = value?.toLowerCase().split(/\s+/).includes('canonical') ?? false;
      }
      if (name?.toLowerCase() === 'href') href = value?.trim();
    }
    if (canonical && href) return href;
  }
  return undefined;
}
