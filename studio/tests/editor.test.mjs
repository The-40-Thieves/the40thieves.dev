import assert from 'node:assert/strict';
import test from 'node:test';
import { dataset, projectId } from '../project.ts';
import { checkMedia } from '../schemaTypes/media.ts';
import { checkSlug } from '../schemaTypes/slug.ts';

test('manually entered slugs must be accepted by the hub', () => {
  for (const current of ['agent-graph', 'reliquary-tc', 'release-2']) {
    assert.equal(checkSlug({ current }), true);
  }
  for (const current of ['', 'Agent_Graph', 'two words', 'two--words', '-slug', 'slug-']) {
    assert.notEqual(checkSlug({ current }), true);
  }
});

test('Studio targets the existing editorial dataset', () => {
  assert.deepEqual({ projectId, dataset }, { projectId: 'cfnvp6ru', dataset: 'the40thieves' });
});

const image = {
  public_id: 'the40thieves/reliquary-tc/cover',
  resource_type: 'image',
  secure_url:
    'https://res.cloudinary.com/dlju18kt4/image/upload/v1/the40thieves/reliquary-tc/cover',
  version: 1,
  type: 'upload',
};

test('galleries accept video while portraits and sharing images require an image', () => {
  const video = { ...image, resource_type: 'video' };
  assert.equal(checkMedia(image), true);
  assert.equal(checkMedia(video, true), true);
  assert.notEqual(checkMedia(video), true);
});

test('reject unsupported Cloudinary accounts, access types, versions and IDs', () => {
  for (const invalid of [
    { secure_url: 'https://res.cloudinary.com/another-account/image/upload/v1/cover' },
    { type: 'authenticated' },
    { version: 0 },
    { public_id: 'cover image' },
  ]) {
    assert.notEqual(checkMedia({ ...image, ...invalid }), true);
  }
});
