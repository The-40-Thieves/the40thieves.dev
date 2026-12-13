/** Only inspect complete link tags. A new tag always ends a malformed opening. */
export function canonicalHref(html: string): string | undefined {
  for (const [tag] of html.matchAll(/<link(?=\s)[^<>]*>/gi)) {
    if (/\srel\s*=\s*(["'])canonical\1/i.test(tag)) {
      return tag.match(/\shref\s*=\s*(["'])([^"']+)\1/i)?.[2];
    }
  }
  return undefined;
}
