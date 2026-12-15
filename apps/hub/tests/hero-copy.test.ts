import { expect, test } from 'vitest';
import { heroCopy } from '../src/lib/hero-copy.ts';

test.each([
  ['É. Zola wrote it. Full text.', 'É. Zola wrote it.', 'Full text.'],
  [
    'Link notes, e.g. French press. Find them later.',
    'Link notes, e.g. French press.',
    'Find them later.',
  ],
  ['Ask Dr. Jones about U.S. research. Read on.', 'Ask Dr. Jones about U.S. research.', 'Read on.'],
  ['Run v2.0.1. Start here. Then search.', 'Run v2.0.1.', 'Start here. Then search.'],
  ['“What did I save?” Ask your vault.', '“What did I save?”', 'Ask your vault.'],
  ['A single line without punctuation', 'A single line without punctuation', ''],
  ['One. Two.\r\nYour own description.', 'One. Two.', 'Your own description.'],
])('sets the hero lead without losing copy in %s', (intro, lead, description) => {
  expect(heroCopy(intro)).toEqual({ lead, description });
});
