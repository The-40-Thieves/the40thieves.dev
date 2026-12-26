import {
  designLibraryJsonSchemaDocument,
  designLibrarySchema,
  DESIGN_LIBRARY_SCHEMA_ID,
} from '@the40thieves/schemas';
import addFormats from 'ajv-formats';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { expect, test } from 'vitest';

test('the published schema and build agree on pending library entries', () => {
  const ajv = new Ajv2020();
  addFormats.default(ajv);
  const valid = ajv.compile(designLibraryJsonSchemaDocument());
  const pending = {
    title: 'Example',
    url: 'https://example.org/',
    category: 'design',
    blurb: null,
    use: 'study',
    licence: null,
    terms: null,
    note: null,
    check: 'pending',
  };
  for (const [item, expected] of [
    [pending, true],
    [{ ...pending, reviewed: '2026-12-25' }, false],
    [{ ...pending, check: 'ok', reviewed: '2026-12-25' }, true],
    [{ ...pending, use: 'clear' }, false],
    [{ ...pending, licence: 'MIT' }, false],
    [{ ...pending, terms: 'https://example.org/licence' }, false],
  ] as const) {
    const file = {
      $schema: DESIGN_LIBRARY_SCHEMA_ID,
      version: 1,
      verified: '2026-11-10',
      categories: [{ id: 'design', name: 'Design', intro: 'Tools.' }],
      items: [item],
      removed: [],
    };
    expect(designLibrarySchema.safeParse(file).success).toBe(expected);
    expect(valid(file)).toBe(expected);
  }
});
