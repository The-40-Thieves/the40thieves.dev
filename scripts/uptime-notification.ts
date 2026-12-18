// Offline only. Call with the Site uptime workflow history and the last delivered
// incident key. Nothing in the deployed workflow invokes this or stores state.
interface Run {
  id: number;
  event: string;
  head_branch: string;
  created_at: string;
  conclusion: string | null;
}

export function prepareNotification(runs: Run[], now: number, openIncident: string | null) {
  const automatic = runs
    .filter((run) => run.event === 'repository_dispatch' && run.head_branch === 'main')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
  if (
    !Number.isFinite(now) ||
    automatic.some(
      (run) =>
        !Number.isSafeInteger(run.id) ||
        run.id <= 0 ||
        !Number.isFinite(Date.parse(run.created_at)) ||
        // The caller may have sampled the clock just before fetching the history.
        Date.parse(run.created_at) > now + 60_000,
    )
  )
    throw new Error('Invalid uptime history');

  const latest = automatic[0];
  const completed = automatic.find((run) => run.conclusion !== null);
  const overdue = (run: Run) => now - Date.parse(run.created_at) >= 45 * 60_000;
  const workflow = 'https://github.com/The-40-Thieves/the40thieves.dev/actions/';
  if (
    !latest ||
    overdue(latest) ||
    (!completed && automatic.some(overdue)) ||
    (completed && overdue(completed))
  ) {
    return openIncident === 'overdue'
      ? null
      : {
          incident: 'overdue',
          subject: 'No recent completed automatic site check',
          url: workflow + 'workflows/uptime.yml',
        };
  }
  if (!completed) return null;
  const url = workflow + 'runs/' + String(completed.id);
  if (completed.conclusion === 'success') {
    return openIncident
      ? { incident: null, subject: 'Automatic site checks recovered', url }
      : null;
  }
  if (['skipped', 'cancelled', 'neutral', 'stale'].includes(completed.conclusion ?? '')) {
    return openIncident === 'incomplete'
      ? null
      : {
          incident: 'incomplete',
          subject: 'Automatic site check ended without a verdict',
          url,
        };
  }
  if (openIncident === 'failed') return null;
  return { incident: 'failed', subject: 'Automatic site check did not pass', url };
}
