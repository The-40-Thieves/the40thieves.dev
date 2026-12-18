// A single SQLite row, shared by every scheduled instance of this Worker.
// The conditional write is the claim. No separate read can race it.
export class PublicationClaim {
  private readonly sql: SqlStorage;

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS publication_tick (id INTEGER PRIMARY KEY, minute INTEGER NOT NULL)',
    );
  }

  fetch(request: Request): Response {
    const path = new URL(request.url).pathname;
    if (request.method !== 'POST' || !/^\/\d+$/.test(path))
      return new Response(null, { status: 400 });
    const minute = Number(path.slice(1));
    if (!Number.isSafeInteger(minute) || minute % 15 !== 5)
      return new Response(null, { status: 400 });
    const claimed = this.sql
      .exec(
        'INSERT INTO publication_tick(id, minute) VALUES (1, ?) ' +
          'ON CONFLICT(id) DO UPDATE SET minute = excluded.minute ' +
          'WHERE excluded.minute > publication_tick.minute RETURNING minute',
        minute,
      )
      .toArray();
    return new Response(null, { status: claimed.length ? 204 : 409 });
  }
}

export async function claimPublication(namespace: DurableObjectNamespace, scheduledTime: number) {
  const claim = namespace.get(namespace.idFromName('publication'));
  const minute = Math.floor(scheduledTime / 60000);
  const response = await claim.fetch('https://publication.internal/' + String(minute), {
    method: 'POST',
  });
  if (response.status === 409) return false;
  if (response.status !== 204)
    throw new Error('Publication claim failed: HTTP ' + String(response.status));
  return true;
}
