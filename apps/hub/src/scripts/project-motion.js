// Bind just the visible project pair for this navigation. No click interception,
// storage, or snapshots of the other rows. Restore the page before BFCache reuse.
(() => {
  if (!('navigation' in window)) return;
  const directory = (path) => path === '/' || path === '/projects/';
  function connect(transition, url) {
    if (
      !transition ||
      !url ||
      !matchMedia('(min-width: 851px) and (prefers-reduced-motion: no-preference)').matches
    )
      return;
    const other = new URL(url);
    if (
      other.origin !== location.origin ||
      directory(other.pathname) === directory(location.pathname)
    )
      return;
    const project = directory(location.pathname) ? other : location;
    const route = /^\/([a-z0-9-]+)\/$/.exec(project.pathname);
    if (!route) return;
    const title = directory(location.pathname)
      ? document.getElementById('project-' + route[1])?.querySelector('.project-link .name')
      : document.querySelector('main[data-product] .stage h1');
    if (!title) return;
    const bounds = title.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= innerHeight) return;
    title.setAttribute('data-journey', '');
    const clear = () => title.removeAttribute('data-journey');
    transition.finished.then(clear, clear);
  }
  window.addEventListener('pageswap', (event) => {
    connect(event.viewTransition, event.activation?.entry.url);
  });
  window.addEventListener('pagereveal', (event) => {
    connect(event.viewTransition, window.navigation.activation?.from?.url);
  });
})();
