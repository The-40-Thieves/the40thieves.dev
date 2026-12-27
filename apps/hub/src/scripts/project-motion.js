// Only animate a directory row into a project. Site navigation, fragment
// links and history traversal keep their normal page transition.
(() => {
  if (!window.navigation) {
    // Older Safari exposes the destination on pageswap but has no Navigation
    // API on arrival. A new tab never swaps out the homepage.
    if (location.pathname !== '/') return;
    window.addEventListener('pageswap', ({ viewTransition, activation }) => {
      if (!viewTransition || !activation?.entry.url) return;
      const target = new URL(activation.entry.url);
      if (target.origin !== location.origin || target.pathname !== '/design/library/') return;
      try {
        sessionStorage.setItem('the40thieves.library-swap', String(Date.now()));
      } catch {
        // The library remains usable without storage.
      }
    });
    return;
  }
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
  function visible(el) {
    const box = el?.getBoundingClientRect();
    return box && box.bottom > 0 && box.top < innerHeight && box.width > 0;
  }
  function capture(transition, title) {
    title.setAttribute('data-journey', '');
    const clear = () => title.removeAttribute('data-journey');
    transition.finished.then(clear, clear);
  }
  window.addEventListener('pageswap', ({ viewTransition, activation }) => {
    if (
      !viewTransition ||
      !enabled.matches ||
      !activation?.entry.url ||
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
