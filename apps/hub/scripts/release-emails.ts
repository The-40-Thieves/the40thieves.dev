// Run against the verified manifest after deployment. Never read a PR artifact.
import { neon } from '@neondatabase/serverless';
import { mail, origin } from '../src/lib/subscriptions.ts';

const { RELEASE_RESEND_KEY: key, RELEASE_SENDER: from, NEON_RELEASE_SENDER_URL: url } = process.env;
if (!key || !from || !url || process.env.RELEASE_EMAIL_ENABLED !== 'true')
  throw Error('Release delivery is disabled');
const sql = neon(url);
const response = await fetch(origin + '/manifest.json', {
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
});
if (!response.ok) throw Error('Manifest unavailable');
const manifest = await response.json<{
  site: string;
  commit: string;
  projects: {
    slug: string;
    listed: boolean;
    release: { published_at: string; tag: string } | null;
  }[];
}>();
if (manifest.site !== origin || manifest.commit !== process.env.GITHUB_SHA)
  throw Error('Unexpected production revision');
for (const { slug, release, listed } of manifest.projects) {
  if (!listed || !release || !/^[a-z0-9-]+$/.test(slug)) continue;
  const when = new Date(release.published_at).toISOString();
  const rows = await sql`select * from releases.due(${slug},${when}::timestamptz)`;
  for (const row of rows) {
    const id = String(row.id);
    const stop = origin + '/subscription?stop=' + id;
    const subject = slug + ' ' + release.tag.replace(/[\r\n]/g, ' ').slice(0, 100);
    await mail(
      key,
      from,
      String(row.recipient),
      subject,
      subject +
        '\n\nRead the release notes at ' +
        origin +
        '/' +
        slug +
        '/#release\n\nUnsubscribe at ' +
        stop,
      'release-' + id + '-' + String(Date.parse(when)),
      stop,
    );
    await sql`select releases.delivered(${id}::uuid,${when}::timestamptz)`;
  }
}
