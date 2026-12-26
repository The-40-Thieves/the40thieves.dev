// Only cache a pinned public runtime. A failed storage operation must not block processing.
export async function runtimeBytes(url, digest) {
  const name = 'runtime-' + digest;
  const matches = async (bytes) => {
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return (
      Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('') === digest
    );
  };
  let root;
  try {
    root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle(name)).getFile();
    const bytes = await file.arrayBuffer();
    if (await matches(bytes)) return bytes;
  } catch {
    /* First run or storage unavailable. */
  }
  const response = await fetch(url, { credentials: 'omit', redirect: 'error' });
  if (!response.ok) throw Error('Runtime unavailable');
  const bytes = await response.arrayBuffer();
  if (!(await matches(bytes))) throw Error('Unexpected runtime revision');
  if (root) {
    try {
      const stream = await (await root.getFileHandle(name, { create: true })).createWritable();
      await stream.write(bytes);
      await stream.close();
    } catch {
      /* This run can proceed from memory. */
    }
  }
  return bytes;
}
