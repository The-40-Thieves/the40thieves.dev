/** A line break lets the editor choose the exact end of the lead. */
export function heroCopy(introduction: string) {
  const text = introduction.trim();
  const lineBreak = text.search(/[\r\n]/);
  if (lineBreak !== -1) {
    return { lead: text.slice(0, lineBreak).trimEnd(), description: text.slice(lineBreak).trim() };
  }

  // Sentence segmentation understands quotes, decimals and URLs, but can
  // still break before a capitalized name after an initial or an honorific.
  const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
  for (const { segment, index } of sentences.segment(text)) {
    if (
      /(?:^|[\s(])(?:\p{L}\.|mr\.|mrs\.|ms\.|dr\.|prof\.|vs\.|fig\.|no\.|(?:\p{L}\.){2,})$/iu.test(
        segment.trimEnd(),
      )
    )
      continue;
    const end = index + segment.length;
    return { lead: text.slice(0, end).trimEnd(), description: text.slice(end).trimStart() };
  }
  return { lead: text, description: '' };
}
