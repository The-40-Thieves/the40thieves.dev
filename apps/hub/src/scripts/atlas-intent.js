// The directory is scrollable before the React island loads. Browser-restored
// scroll positions do not count as input on the new page.
(() => {
  // A shared fragment can arrive after first paint, before React registers hashchange.
  const gestures = new AbortController();
  const done = () => gestures.abort();
  const keepPosition = () => {
    if (!location.hash.startsWith('#stack=')) return;
    document.documentElement.dataset.atlasInteracted = 'true';
    done();
  };
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
    window.addEventListener(type, keepPosition, {
      passive: true,
      capture: true,
      signal: gestures.signal,
    });
  }
  document.addEventListener('atlas:ready', done, { once: true, signal: gestures.signal });
})();
