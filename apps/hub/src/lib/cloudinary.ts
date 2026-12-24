import { cloudinaryPublicIdSchema } from '@the40thieves/schemas';

/** The 13th Letter's Cloudinary cloud. Delivery URLs are public, so the name is not a secret. */
export const CLOUDINARY_CLOUD_NAME = 'dlju18kt4';

/** Every image the site shows from Cloudinary starts with this; the sanitiser and the CSP pin it. */
export const CLOUDINARY_IMAGE_BASE = `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/upload/`;

const VIDEO_BASE = `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/video/upload/`;

type Asset = { public_id: string; version?: number | null; width?: number | null };

// Existing editorial entries predate the version projection. Preserve their URLs.
function path(asset: Asset) {
  const id = cloudinaryPublicIdSchema.parse(asset.public_id);
  if (asset.version == null) return id;
  if (!Number.isSafeInteger(asset.version) || asset.version < 1)
    throw new Error('Invalid asset version');
  return 'v' + String(asset.version) + '/' + id;
}

export function imageUrl(asset: Asset, width: number) {
  const w = Math.min(asset.width ?? width, width);
  if (!Number.isSafeInteger(w) || w < 1) throw new Error('Invalid image width');
  return `${CLOUDINARY_IMAGE_BASE}f_auto,q_auto,w_${String(w)}/${path(asset)}`;
}

export function imageSources(asset: Asset, max = 1200) {
  // Each descriptor must match the actual delivered width, including small originals.
  const limit = Math.min(asset.width ?? max, max);
  return [...[320, 480, 768, 960, 1200, 1600].filter((w) => w < limit), limit]
    .map((width) => imageUrl(asset, width) + ' ' + String(width) + 'w')
    .join(', ');
}

export function portraitUrl(asset: Asset, size: 80 | 160) {
  const side = String(size);
  return `${CLOUDINARY_IMAGE_BASE}c_fill,g_auto,w_${side},h_${side},f_auto,q_auto/${path(asset)}`;
}

// Preserve the edges of product screenshots and keep the output format predictable for crawlers.
export function shareUrl(asset: Asset) {
  return `${CLOUDINARY_IMAGE_BASE}c_pad,b_rgb:0e0f11,w_1200,h_630,f_jpg,q_auto/${path(asset)}`;
}

export function demoPoster(asset: Asset) {
  return `${VIDEO_BASE}f_auto,q_auto:eco,c_limit,w_768/${path(asset)}.jpg`;
}

/** Strip sound from product clips and deliver a browser-compatible MP4. */
export function demoUrl(asset: Asset, width: 640 | 1200 = 1200) {
  return `${VIDEO_BASE}ac_none,q_auto,c_limit,w_${String(width)}/${path(asset)}.mp4`;
}
