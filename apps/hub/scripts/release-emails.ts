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
// Each operation needs its own deadline, including reporting after a failed GitHub scan.
const query = () =>
  neon(url, { fetchOptions: { signal: AbortSignal.timeout(10000), redirect: 'error' } });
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
  }[];
}>();
if (
  !process.env.GITHUB_SHA ||
  manifest.site !== origin ||
  manifest.commit !== process.env.GITHUB_SHA
)
  throw Error('Unexpected production revision');
let failures = 0;
let held = false;
let invalidJobs = 0;
for (const { slug, repo, listed } of manifest.projects) {
  if (!listed || !/^[a-z0-9-]+$/.test(slug)) continue;
  try {
    // Only the complete, current GitHub listing authorizes delivery, even on retries.
    const history: PublishedRelease[] = [];
    for await (const item of releaseHistory(repo)) {
      if (!item.url.startsWith(repo + '/releases/tag/') || /[\r\n]/.test(item.url))
        throw Error('Unexpected release link');
      history.push(item);
    }
    await query()`select releases.reconcile(${slug},${JSON.stringify(history)}::jsonb)`;
    failures += await drain(
      {
        async page(cursor) {
          const jobs =
            await query()`select id from releases.due(${slug},${cursor}::uuid) order by id`;
          return jobs.map((job) => String(job.id));
        },
        async claim(id, lease) {
          const row = (
            await query()`select * from releases.claim(${slug},${id}::uuid,${lease}::uuid)`
          ).at(0);
          return row
            ? {
                attempt: Number(row.attempt),
                recipient: String(row.recipient),
                unsubscribe: String(row.unsubscribe),
                version: String(row.version),
                link: String(row.link),
              }
            : null;
        },
        async refused(id, attempt, invalid) {
          await query()`select releases.refused(${id}::uuid,${attempt}::int,${invalid}::boolean)`;
        },
        async delivered(id) {
          await query()`select releases.delivered(${id}::uuid)`;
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
// Check the whole queue, including projects removed from the public manifest.
try {
  const [review] =
    await query()`select releases.needs_review(NULL) as held, releases.invalid_jobs(NULL) as invalid`;
  held = Boolean(review.held);
  invalidJobs = Number(review.invalid);
} catch {
  failures++;
}
if (invalidJobs) console.error('Active deliveries awaiting payload correction:', invalidJobs);
if (held)
  throw Error(
    'Unresolved release deliveries require provider reconciliation. Check other failures before retrying.',
  );
if (failures || invalidJobs)
  throw Error(
    'Release processing incomplete. Check invalid payloads before retrying transient failures after the lease expires.',
  );
