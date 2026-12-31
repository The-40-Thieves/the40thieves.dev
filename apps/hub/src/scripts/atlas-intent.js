// The directory is scrollable before the React island loads. Browser-restored
// scroll positions do not count as input on the new page.
(() => {
  // Start the ridge ahead of hydration,
  // once the theme script has selected the right artwork.
  if (!location.hash && matchMedia('(forced-colors: none)').matches) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.fetchPriority = 'high';
    const palette = document.documentElement.dataset.theme === 'light' ? 'day' : 'night';
    link.href =
      '/brand/summit-' +
      palette +
      (matchMedia('(max-width: 760px)').matches ? '-small.webp' : '.webp');
    document.head.append(link);
  }
  // A shared fragment can arrive after first paint, before React registers hashchange.
  const gestures = new AbortController();
  const done = () => gestures.abort();
  const keepPosition = () => {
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
