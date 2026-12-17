const labels = {
  SUCCESS: 'Checks passed',
  FAILURE: 'Checks failed',
  ERROR: 'Check error',
  EXPECTED: 'Awaiting checks',
  PENDING: 'Checks pending',
};
interface Row {
  repo: string;
  sha: string;
  checks: keyof typeof labels | null;
  pulls: number;
  issues: number;
  milestones: number;
}
interface Feed {
  at: string;
  rows: Row[];
}

export async function updateActivity(section: HTMLElement) {
  const { repo, built } = section.dataset;
  if (!repo || !built) return;
  const res = await fetch('/activity.json', { signal: AbortSignal.timeout(5000) });
  if (res.status !== 200) return;
  const data: Feed = await res.json();
  const time = Date.parse(data.at);
  if (!Number.isFinite(time) || time <= Date.parse(built) || Math.abs(Date.now() - time) > 900000)
    return;
  const row = data.rows.find((r) => r.repo === repo);
  if (!row || !/^[0-9a-f]{40}$/.test(row.sha)) return;
  const dates = section.querySelector<HTMLElement>('[data-activity-date]');
  const status = section.querySelector<HTMLAnchorElement>('[data-checks]');
  if (!dates || !status) return;
  const counts = [
    ['pulls', row.pulls],
    ['issues', row.issues],
    ['milestones', row.milestones],
  ] as const;
  if (counts.some(([, n]) => !Number.isSafeInteger(n) || n < 0)) return;
  for (const [path, count] of counts) {
    const a = Array.from(section.querySelectorAll('a')).find((el) => el.href === repo + '/' + path);
    if (a) a.textContent = a.textContent.replace(/\s*\(\d+\)$/, '') + ' (' + String(count) + ')';
  }
  status.href = repo + '/commit/' + row.sha;
  const hasChecks = row.checks && Object.hasOwn(labels, row.checks);
  status.textContent =
    (row.checks && hasChecks ? labels[row.checks] : 'Latest commit') + ' · ' + row.sha.slice(0, 7);
  if (status.parentElement) status.parentElement.hidden = false;
  dates.textContent =
    (hasChecks ? ' · Checks and counts updated ' : ' · Counts updated ') +
    new Date(time).toISOString().slice(0, 16).replace('T', ' ') +
    ' UTC';
}
