// Pair visible homepage swatches with the library. Project heading transitions
// are limited to new visits from a directory row.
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
  function visible(el) {
    const box = el?.getBoundingClientRect();
    return (
      box &&
      box.bottom > 0 &&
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
  window.addEventListener('pageswap', ({ viewTransition, activation }) => {
    if (!viewTransition || !activation?.entry?.url) return;
    if (location.pathname !== '/' && location.pathname !== '/projects/') return;
    const url = new URL(activation.entry.url);
    const source = activation.from?.key;
    if (!source || url.origin !== location.origin) return;
    if (location.pathname === '/' && url.pathname === '/design/library/') {
      if (matchMedia('(forced-colors: active)').matches) return;
      if (!visible(document.querySelector('.mini-fan'))) return;
      try {
        sessionStorage.setItem(key, source + '/design/library');
      } catch {
        // Without the marker the illustration stays part of the page.
      }
      return;
    }
    if (!enabled.matches || activation.navigationType !== 'push') return;
    const slug = /^\/([a-z0-9-]+)\/$/.exec(url.pathname)?.[1];
    if (!slug || url.hash) return;
    const title = document.getElementById('project-' + slug)?.querySelector('.project-link .name');
    if (!visible(title)) return;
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
