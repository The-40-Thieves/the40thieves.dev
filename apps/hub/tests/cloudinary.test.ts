import { expect, test } from 'vitest';

import {
  CLOUDINARY_IMAGE_BASE,
  imageUrl,
  demoUrl,
  imageSources,
  shareUrl,
  portraitUrl,
  demoPoster,
} from '../src/lib/cloudinary.ts';

test('gallery URLs use responsive image widths and restrict silent clips to the configured cloud', () => {
  expect(imageSources({ public_id: 'vault' })).toContain(
    imageUrl({ public_id: 'vault' }, 320) + ' 320w',
  );
  expect(imageSources({ public_id: 'vault' })).toContain(
    imageUrl({ public_id: 'vault' }, 1200) + ' 1200w',
  );
  expect(demoUrl({ public_id: 'demo/vault' })).toBe(
    'https://res.cloudinary.com/dlju18kt4/video/upload/ac_none,q_auto,c_limit,w_1200/demo/vault.mp4',
  );
  expect(() => demoUrl({ public_id: '../video' })).toThrow();
});

test('imageUrl builds a delivery URL with automatic format and quality at the asked width', () => {
  expect(imageUrl({ public_id: 'the40thieves/codecalc-0-13' }, 1200)).toBe(
    'https://res.cloudinary.com/dlju18kt4/image/upload/f_auto,q_auto,w_1200/the40thieves/codecalc-0-13',
  );
  expect(CLOUDINARY_IMAGE_BASE).toBe('https://res.cloudinary.com/dlju18kt4/image/upload/');
});

test('imageUrl refuses a public id that could escape the upload path or smuggle a transform', () => {
  for (const bad of ['../x', 'a b', 'x?y', 'x/../y', '', 'f_auto,q_auto/x']) {
    expect(() => imageUrl({ public_id: bad }, 800), bad).toThrow(/public_id/);
  }
});
test('updated assets carry a version in every delivery URL and small images stay native', () => {
  const asset = { public_id: 'hub/thumbnail', width: 460, version: 123 };
  for (const url of [
    imageUrl(asset, 1200),
    shareUrl(asset),
    portraitUrl(asset, 160),
    demoPoster(asset),
    demoUrl(asset, 640),
  ]) {
    expect(url).toContain('/v123/hub/thumbnail');
  }
  expect(shareUrl(asset)).toContain('w_1200,h_630,f_jpg');
  expect(portraitUrl(asset, 80)).toContain('g_auto,w_80,h_80');
  expect(imageSources(asset)).toBe(
    imageUrl(asset, 320) + ' 320w, ' + imageUrl(asset, 460) + ' 460w',
  );
  expect(imageUrl(asset, 1200)).toBe(imageUrl(asset, 460));
  expect(imageSources({ ...asset, width: 120 })).toContain(' 120w');
  expect(() => imageUrl({ ...asset, version: -1 }, 320)).toThrow();
});
