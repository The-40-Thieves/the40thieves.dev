// Run against the verified manifest after deployment. Never read a PR artifact.
import { neon } from '@neondatabase/serverless';
import { mail, origin } from '../src/lib/subscriptions.ts';
import {
  drain,
  unsubscribeLink,
  releaseHistory,
  type PublishedRelease,
} from '../src/lib/release-delivery.ts';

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
    repo: string;
    release: PublishedRelease | null;
  }[];
}>();
if (
  !process.env.GITHUB_SHA ||
  manifest.site !== origin ||
  manifest.commit !== process.env.GITHUB_SHA
)
  throw Error('Unexpected production revision');
let failures = 0;
for (const { slug, repo, release, listed } of manifest.projects) {
  if (!listed || !/^[a-z0-9-]+$/.test(slug)) continue;
  const enqueue = async (item: PublishedRelease) => {
    if (!item.url.startsWith(repo + '/releases/tag/') || /[\r\n]/.test(item.url))
      throw Error('Unexpected release link');
    const when = new Date(item.published_at).toISOString();
    await sql`select releases.enqueue(${slug},${when}::timestamptz,${item.tag},${item.url})`;
  };
  try {
    if (release) await enqueue(release);
    for await (const item of releaseHistory(repo)) await enqueue(item);
  } catch {
    failures++;
  }
  try {
    failures += await drain(
      {
        async page(cursor) {
          const jobs = await sql`select id from releases.due(${slug},${cursor}::uuid) order by id`;
          return jobs.map((job) => String(job.id));
        },
        async claim(id) {
          const row = (await sql`select * from releases.claim(${slug},${id}::uuid)`).at(0);
          return row
            ? {
                recipient: String(row.recipient),
                unsubscribe: String(row.unsubscribe),
                version: String(row.version),
                link: String(row.link),
              }
            : null;
        },
        async delivered(id) {
          await sql`select releases.delivered(${id}::uuid)`;
        },
      },
      async (id, member) => {
        const subject = slug + ' ' + member.version.replace(/[\r\n]/g, ' ').slice(0, 100);
        await mail(
          key,
          from,
          member.recipient,
          subject,
          subject +
            '\n\nRead the release notes at ' +
            member.link +
            '\n\nUnsubscribe at ' +
            unsubscribeLink(member.unsubscribe),
          'release-' + id,
        );
      },
    );
  } catch {
    failures++;
  }
}
if (failures) throw Error('Release processing incomplete. Retry after the delivery lease expires.');
