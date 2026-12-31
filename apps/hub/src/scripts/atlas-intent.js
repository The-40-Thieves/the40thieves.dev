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
  // Keep the shared fragment intact even before the React island is ready.
  document.addEventListener('click', (event) => {
    if (
      !(event.target instanceof Element) ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const anchor = event.target.closest(
      'a[href="#builder"], a[href="#main-content"], a[href="#server-directory"]',
    );
    if (
      !(anchor instanceof HTMLAnchorElement) ||
      !new URLSearchParams(location.hash.slice(1)).has('stack')
    )
      return;
    event.preventDefault();
    const target = document.getElementById(anchor.hash.slice(1));
    if (!target) return;
    document.documentElement.dataset.atlasInteracted = 'true';
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  });
  // Native keyboard focus can land behind a sticky dock without triggering a scroll.
  document.addEventListener('focusin', (event) => {
    const target = event.target;
    if (
      !(target instanceof HTMLElement) ||
      target.dataset.historyFocus ||
      !target.matches('.ta-directory :focus-visible:not(.ta-jump)')
    )
      return;
    requestAnimationFrame(() => {
      if (document.activeElement !== target) return;
      const dock = document.querySelector('.ta-dock')?.getBoundingClientRect();
      if (!dock?.height) return;
      const top = Math.max(
        0,
        document.querySelector('.masthead')?.getBoundingClientRect().bottom ?? 0,
      );
      const bottom = Math.min(window.innerHeight, dock.top);
      const height = bottom - top;
      if (height <= 0) return;
      const rect = target.getBoundingClientRect();
      const focus =
        rect.height + 12 <= height
          ? rect
          : (target.querySelector('.ta-label strong')?.getBoundingClientRect() ?? rect);
      const gap = Math.max(0, Math.min(6, (height - focus.height) / 2));
      const shift =
        focus.height >= height
          ? focus.top - top
          : Math.min(0, focus.top - top - gap) + Math.max(0, focus.bottom + gap - bottom);
      if (Math.abs(shift) >= 0.5) window.scrollBy({ top: shift, behavior: 'instant' });
    });
  });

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
