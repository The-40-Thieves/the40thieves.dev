(() => {
  if (!('navigation' in window)) return;
  const key = 'the40thieves.project-transition';
  const enabled = matchMedia('(min-width: 851px) and (prefers-reduced-motion: no-preference)');
  // On a streamed page, wait for the destination heading before taking
  // its snapshot. Direct visits have no marker and never wait.
  try {
    const from = window.navigation.activation?.from?.key;
    if (
      enabled.matches &&
      from &&
      sessionStorage.getItem(key) === from + location.pathname.slice(0, -1)
    ) {
      const heading = document.createElement('link');
      heading.rel = 'expect';
      heading.href = location.pathname === '/reliquary-tc/' ? '#hero-title' : '#page-title';
      heading.setAttribute('blocking', 'render');
      document.head.append(heading);
    }
  } catch {
    // Storage is optional.
  }
  function visible(el, top = 0) {
    const box = el?.getBoundingClientRect();
    return (
      box &&
      box.bottom > top &&
      box.top < innerHeight &&
      box.right > 0 &&
      box.left < innerWidth &&
      box.width > 0 &&
      box.height > 0
    );
  }
  function capture(transition, title) {
    title.setAttribute('data-journey', '');
    const clear = () => title.removeAttribute('data-journey');
    transition.finished.then(clear, clear);
  }
  // Visible swatches pair on both new visits and history restores. This
  // handoff never captures a heading or changes the homepage theme switch.
  if (location.pathname === '/') {
    const fanKey = 'the40thieves.library-transition';
    function clearFan() {
      try {
        sessionStorage.removeItem(fanKey);
      } catch {
        // Storage is optional.
      }
    }
    // A stopped load may never consume the handoff. Returning to the same
    // history entry must not revive it on the next trip.
    window.addEventListener('pagereveal', clearFan);
    // Swatches use the scene breakpoint, independent of project headings.
    const swatches = matchMedia(
      '(min-width: 801px) and (prefers-reduced-motion: no-preference) and (forced-colors: none)',
    );
    window.addEventListener('pageswap', ({ viewTransition, activation }) => {
      clearFan();
      if (!swatches.matches || !viewTransition || !activation?.entry?.url || !activation.from?.key)
        return;
      const url = new URL(activation.entry.url);
      if (url.origin !== location.origin || url.pathname !== '/design/library/') return;
      // The compact class also appears below the CSS pill breakpoint.
      const header = document.querySelector(
        matchMedia('(min-width: 1100px)').matches && document.querySelector('.masthead.compact')
          ? '.masthead .site-header'
          : '.masthead',
      );
      if (
        !visible(
          document.querySelector('.mini-fan'),
          Math.max(0, header?.getBoundingClientRect().bottom ?? 0),
        )
      )
        return;
      try {
        sessionStorage.setItem(fanKey, activation.from.key);
      } catch {
        // Without the marker the illustration stays part of the page.
      }
    });
  }
  // Only animate a directory row into a project. Site navigation, fragment
  // links and history traversal keep their normal page transition.
  window.addEventListener('pageswap', ({ viewTransition, activation }) => {
    if (
      !viewTransition ||
      !enabled.matches ||
      !activation?.entry?.url ||
      activation.navigationType !== 'push'
    )
      return;
    if (location.pathname !== '/' && location.pathname !== '/projects/') return;
    const url = new URL(activation.entry.url);
    const slug = /^\/([a-z0-9-]+)\/$/.exec(url.pathname)?.[1];
    if (!slug || url.origin !== location.origin || url.hash) return;
    const title = document.getElementById('project-' + slug)?.querySelector('.project-link .name');
    const source = activation.from?.key;
    if (!source || !visible(title)) return;
    // Hand off only a browser-generated entry key and the public slug. No
    // search, fragment or filter values. The next reveal consumes the marker.
    try {
      sessionStorage.setItem(key, source + '/' + slug);
    } catch {
      return;
    }
    capture(viewTransition, title);
  });
  window.addEventListener('pagereveal', ({ viewTransition }) => {
    let marker;
    try {
      marker = sessionStorage.getItem(key);
      if (marker) sessionStorage.removeItem(key);
    } catch {
      return;
    }
    const from = window.navigation.activation?.from?.key;
    if (!viewTransition || !marker || !from || marker !== from + location.pathname.slice(0, -1))
      return;
    const title = document.querySelector('main[data-product] .stage h1');
    if (!enabled.matches || !visible(title)) {
      viewTransition.skipTransition();
      return;
    }
    capture(viewTransition, title);
  });
})();
