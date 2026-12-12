/** Keep Cloudinary choices compatible with the hub's public, versioned delivery URLs. */
export function checkMedia(value: unknown, allowVideo = false): true | string {
  if (!value) return true;
  if (typeof value !== 'object') return 'Choose an asset in the media library.';
  const asset = value as {
    public_id?: string;
    resource_type?: string;
    type?: string;
    secure_url?: string;
    version?: number;
  };
  if (
    !asset.public_id ||
    !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*(?:\.[A-Za-z0-9]+)?$/.test(asset.public_id)
  ) {
    return 'Choose a public ID with letters, numbers, underscores, hyphens and folder separators. Remove spaces.';
  }
  if (asset.type && asset.type !== 'upload') return 'Choose a public upload.';
  if (asset.version != null && (!Number.isSafeInteger(asset.version) || asset.version < 1))
    return 'Select this asset again to refresh its version.';
  if (asset.secure_url && !asset.secure_url.startsWith('https://res.cloudinary.com/dlju18kt4/'))
    return "Choose an asset from the hub's Cloudinary account.";
  if (asset.resource_type !== 'image' && !(allowVideo && asset.resource_type === 'video'))
    return allowVideo ? 'Choose an image or video.' : 'Choose an image.';
  return true;
}
