import { prepareNotification, type Run } from './uptime-notification.ts';

const history =
  'https://api.github.com/repos/The-40-Thieves/the40thieves.dev/actions/workflows/uptime.yml/runs?event=repository_dispatch&branch=main&per_page=100';

function completedRuns(payload: unknown, now: number): Run[] {
  if (
    !payload ||
    typeof payload !== 'object' ||
    !('workflow_runs' in payload) ||
    !Array.isArray(payload.workflow_runs)
  ) {
    throw new Error('Invalid uptime history response');
  }
  const runs: Run[] = [];
  for (const row of payload.workflow_runs as unknown[]) {
    if (!row || typeof row !== 'object' || !('event' in row) || !('head_branch' in row))
      throw new Error('Invalid uptime history row');
    if (row.event !== 'repository_dispatch' || row.head_branch !== 'main') continue;
    if (!('status' in row) || !('conclusion' in row) || typeof row.status !== 'string')
      throw new Error('Invalid uptime status');
    if (row.status !== 'completed' && row.conclusion === null) continue;
    if (
      row.status !== 'completed' ||
      typeof row.conclusion !== 'string' ||
      !row.conclusion ||
      !('id' in row) ||
      typeof row.id !== 'number' ||
      !Number.isSafeInteger(row.id) ||
      row.id <= 0 ||
      !('created_at' in row) ||
      typeof row.created_at !== 'string' ||
      !(Date.parse(row.created_at) <= now + 60_000)
    ) {
      throw new Error('Invalid completed uptime run');
    }
    runs.push({
      id: row.id,
      event: row.event,
      head_branch: row.head_branch,
      conclusion: row.conclusion,
      created_at: row.created_at,
    });
  }
  return runs;
}

export async function checkHistory(token: string, request = fetch, clock = Date.now) {
  if (!token) throw new Error('Missing Actions read token');
  const response = await request(history, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error('Uptime history request failed with HTTP ' + String(response.status));
  const payload: unknown = await response.json();
  const now = clock();
  // A pending run alone never proves that a probe finished.
  const incident = prepareNotification(completedRuns(payload, now), now, null);
  if (incident) throw new Error(incident.subject + ' ' + incident.url);
}

if (import.meta.main) {
  await checkHistory(process.env.GH_TOKEN ?? '');
  console.log('Latest completed automatic site check passed within 45 minutes.');
}
