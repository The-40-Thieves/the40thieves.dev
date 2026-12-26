// Persist only the test tone's target for a discarded tab. Never store file data or names.
const key = 'forge-test-tone';
async function pruneExpired() {
  try {
    const root = /** @type {FileSystemDirectoryHandle & {keys(): AsyncIterable<string>}} */ (
      await navigator.storage.getDirectory()
    );
    for await (const name of root.keys()) {
      if (!/^tone-[0-9a-f-]{36}$/.test(name)) continue;
      const entry = await (await root.getFileHandle(name)).getFile();
      if (Date.now() - entry.lastModified > 3600000) await root.removeEntry(name);
    }
  } catch {
    /* Another tab may already have removed a checkpoint. */
  }
}
export async function interruptedTone() {
  void pruneExpired();
  try {
    const name = sessionStorage.getItem(key);
    if (!name || !/^tone-[0-9a-f-]{36}$/.test(name)) return;
    const root = await navigator.storage.getDirectory();
    const entry = await (await root.getFileHandle(name)).getFile();
    if (Date.now() - entry.lastModified > 3600000) return;
    const value = await entry.text();
    if (['-14', '-16', '-20'].includes(value)) return value;
  } catch {
    /* No checkpoint. */
  }
}
export async function forgetTone() {
  // Duplicated tabs inherit this pointer. Only expiry can reclaim the shared file.
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Private storage may be unavailable. */
  }
}
/** @param {string} target */
export async function rememberTone(target) {
  await forgetTone();
  void pruneExpired();
  try {
    const root = await navigator.storage.getDirectory();
    const name = 'tone-' + crypto.randomUUID();
    const entry = await root.getFileHandle(name, { create: true });
    try {
      const stream = await entry.createWritable();
      await stream.write(target);
      await stream.close();
      sessionStorage.setItem(key, name);
    } catch {
      // Nothing was published to a tab, so this file is safe to reclaim now.
      await root.removeEntry(name);
    }
  } catch {
    /* The test tone still works without persistent storage. */
  }
}
