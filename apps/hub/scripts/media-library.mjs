// Local, opt-in tools. The normal site build never needs Cloudinary administration credentials.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  CLOUDINARY_CLOUD_NAME,
  demoPoster,
  demoUrl,
  imageUrl,
  shareUrl,
} from '../src/lib/cloudinary.ts';
import projects from './showcase-content.json' with { type: 'json' };

const out = fileURLToPath(new URL('../../../test-results/media', import.meta.url));
const command = process.argv[2] ?? 'report';
if (!['report', 'upload', 'prepare'].includes(command))
  throw new Error('Use report, upload or prepare');
const prefix = 'the40thieves';
function cli(...args) {
  try {
    const output = JSON.parse(
      execFileSync('cld', args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 60000,
        maxBuffer: 4 * 1024 * 1024,
      }),
    );
    if (output.error) throw new Error();
    return output;
  } catch {
    // CLI exceptions can include credentials. Never echo raw CLI responses or errors.
    throw new Error(
      'Cloudinary ' +
        args.slice(0, 2).join(' ') +
        ' failed. Check CLI authentication and network access.',
    );
  }
}
if (cli('config', '--json').cloud_name !== CLOUDINARY_CLOUD_NAME)
  throw new Error('Select the Cloudinary environment used by the hub.');
const files = projects.flatMap((project) =>
  ['preview', 'share', ...(project.walkthrough ? ['walkthrough'] : [])].map((role) => {
    const video = role === 'walkthrough';
    const folder = prefix + '/' + project.slug;
    return {
      project,
      role,
      folder,
      id: folder + '/' + role,
      kind: video ? 'video' : 'image',
      tags: [prefix, project.slug, role, ...project.keywords],
      alt: project[role],
      caption:
        role === 'preview'
          ? project.caption
          : video
            ? project.videoCaption
            : project.title + ' social preview',
      file: join(out, project.slug + '-' + role + (video ? '.mp4' : '.png')),
    };
  }),
);

function list() {
  const library = new Map();
  for (const kind of ['image', 'video']) {
    let cursor;
    do {
      const page = cli(
        'admin',
        'resources',
        'type=upload',
        'resource_type=' + kind,
        'prefix=' + prefix + '/',
        'max_results=100',
        'tags=true',
        'context=true',
        ...(cursor ? ['next_cursor=' + cursor] : []),
      );
      for (const asset of page.resources) library.set(asset.public_id, asset);
      cursor = page.next_cursor;
    } while (cursor);
  }
  return library;
}
function validate(file, asset) {
  const custom = asset?.context?.custom;
  if (
    !asset ||
    asset.resource_type !== file.kind ||
    asset.asset_folder !== file.folder ||
    !file.tags.every((tag) => asset.tags?.includes(tag)) ||
    custom?.alt !== file.alt ||
    custom?.project !== file.project.slug ||
    !/^[0-9a-f]{64}$/.test(custom?.sha256 ?? '') ||
    custom?.caption !== file.caption
  )
    return false;
  return true;
}
async function checkDelivery(file, asset) {
  const variants =
    file.kind === 'video'
      ? [demoUrl(asset), demoUrl(asset, 640), demoPoster(asset)]
      : [file.role === 'share' ? shareUrl(asset) : imageUrl(asset, 1200)];
  return Promise.all(
    variants.map(async (url) => {
      const video = url.endsWith('.mp4');
      const response = await fetch(url, {
        method: 'HEAD',
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
        headers: { Accept: video ? 'video/mp4' : 'image/avif,image/webp,image/*' },
      });
      const type = response.headers.get('content-type')?.split(';')[0];
      const bytes = Number(response.headers.get('content-length')) || null;
      const healthy = response.ok && (video ? type === 'video/mp4' : type?.startsWith('image/'));
      if (!healthy) process.exitCode = 1;
      return {
        status: response.status,
        type,
        bytes,
        ...(bytes && file.kind === 'image'
          ? { savedPercent: Math.round(100 * (1 - bytes / asset.bytes)) }
          : {}),
      };
    }),
  );
}
const library = list();
if (command === 'upload') {
  // Preflight the entire batch before issuing any write. Dynamic folder names and public IDs are independent.
  const batch = files.map((file) => {
    const data = readFileSync(file.file);
    const digest = createHash('sha256').update(data).digest('hex');
    const existing = library.get(file.id);
    if (existing && (!validate(file, existing) || existing.context.custom.sha256 !== digest))
      throw new Error('Existing asset differs. Use a new public ID for ' + file.id);
    if (!file.alt || !file.caption || /[|=\\]/.test(file.alt + file.caption))
      throw new Error('Invalid media description for ' + file.id);
    return { file, digest, existing };
  });
  for (const { file, digest, existing } of batch) {
    if (existing) continue;
    const result = cli(
      'uploader',
      'upload',
      file.file,
      'resource_type=' + file.kind,
      'public_id=' + file.id,
      'asset_folder=' + file.folder,
      '-O',
      'overwrite',
      'false',
      '-O',
      'tags',
      JSON.stringify(file.tags),
      '-o',
      'context',
      'alt=' +
        file.alt +
        '|caption=' +
        file.caption +
        '|sha256=' +
        digest +
        '|project=' +
        file.project.slug,
    );
    if (result.public_id !== file.id || result.existing)
      throw new Error('Check public ID ' + file.id);
    console.log('Created', result.public_id, result.width, result.height);
  }
} else if (command === 'report') {
  const { last_updated, plan, credits, bandwidth, storage, transformations } = cli(
    'admin',
    'usage',
  );
  const rows = [];
  for (const file of files) {
    const asset = library.get(file.id);
    const row = {
      asset: file.id,
      bytes: asset?.bytes ?? 0,
      status: !asset ? 'missing' : validate(file, asset) ? 'ready' : 'review',
    };
    if (asset && process.argv.includes('--originals')) {
      const data = readFileSync(file.file);
      row.originalMatches =
        data.length === asset.bytes &&
        createHash('sha256').update(data).digest('hex') === asset.context?.custom?.sha256;
      if (!row.originalMatches) row.status = 'review';
    }
    if (asset && process.argv.includes('--delivery'))
      row.delivery = await checkDelivery(file, asset);
    rows.push(row);
  }
  const report = {
    asOf: last_updated,
    plan,
    credits,
    bandwidthBytes: bandwidth.usage,
    storedBytes: storage.usage,
    transformations: transformations.usage,
    hubAssetCount: library.size,
    hubOriginalBytes: [...library.values()].reduce((total, a) => total + a.bytes, 0),
    assets: rows,
  };
  console.log(JSON.stringify(report, null, 2));
  if (rows.some((row) => row.status !== 'ready')) process.exitCode = 1;
} else {
  function media(slug, role) {
    const file = files.find((item) => item.project.slug === slug && item.role === role);
    const asset = library.get(file.id);
    if (!validate(file, asset)) throw new Error('Missing or inconsistent metadata for ' + file.id);
    const { public_id, resource_type, type, format, version, width, height, bytes, secure_url } =
      asset;
    return {
      _type: 'cloudinary.asset',
      _version: 1,
      public_id,
      resource_type,
      type,
      format,
      version,
      width,
      height,
      bytes,
      secure_url,
    };
  }
  const drafts = projects.map((project) => {
    const { slug, title, summary } = project;
    const gallery = [
      {
        _key: 'preview',
        _type: 'media',
        asset: media(slug, 'preview'),
        alt: project.preview,
        caption: project.caption,
      },
    ];
    if (project.walkthrough)
      gallery.push({
        _key: 'walkthrough',
        _type: 'media',
        asset: media(slug, 'walkthrough'),
        alt: project.walkthrough,
        caption: project.videoCaption,
      });
    return {
      _id: 'drafts.showcase-' + slug,
      _type: 'projectShowcase',
      slug: { _type: 'slug', current: slug },
      summary,
      gallery,
      seo: {
        _type: 'object',
        title: title + ' | The 40 Thieves',
        description: summary,
        image: { _type: 'object', asset: media(slug, 'share'), alt: project.share },
      },
    };
  });
  const urls = drafts.map((d) => ({
    slug: d.slug.current,
    share: shareUrl(d.seo.image.asset),
    image: imageUrl(d.gallery[0].asset, 1200),
    ...(d.gallery[1]
      ? {
          video: demoUrl(d.gallery[1].asset),
          mobileVideo: demoUrl(d.gallery[1].asset, 640),
          poster: demoPoster(d.gallery[1].asset),
        }
      : {}),
  }));
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, 'showcase-drafts.ndjson'),
    drafts.map((doc) => JSON.stringify(doc)).join('\n') + '\n',
  );
  writeFileSync(join(out, 'delivery.json'), JSON.stringify(urls, null, 2) + '\n');
  console.log('Prepared', drafts.length, 'local drafts. Nothing sent to Sanity.');
}
