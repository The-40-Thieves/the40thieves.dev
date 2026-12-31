// Apply the saved palette before the first paint, including on full-page navigations.
(() => {
  const key = 'the40thieves.theme';
  const root = document.documentElement;
  const tint = document.querySelector('meta[name="theme-color"]');
  // Transitions paint asynchronously. Every click must toggle the latest choice.
  let light = root.dataset.theme === 'light';
  function apply() {
    root.dataset.theme = light ? 'light' : 'dark';
    tint.content = light ? '#f7f5ef' : '#090e14';
  }
  function restore() {
    try {
      light = localStorage.getItem(key) === 'light';
    } catch {
      // Keep the in-memory choice when storage is unavailable.
    }
    apply();
  }
  restore();
  // Match Dawn's CSS before stylesheet discovery without fetching both palettes.
  // Match followProjectBookmark in index.astro. In-page fragments still need the poster.
  const redirect = /^#(?:principle|sample-vault|ecosystem|tools|more|project-[a-z0-9-]+)$/.test(
    location.hash,
  );
  const landing =
    location.pathname === '/' && !redirect && matchMedia('(max-width: 850px)').matches;
  const hero = root.dataset.summit;
  const playground = /^\/alexandria\/try\/?$/.test(location.pathname);
  function jumpsPastVault() {
    if (!location.hash) return false;
    // MemoryDemo also scrolls to these exact option keys without an element ID.
    if (/^#sample-(?:french-press|pour-over|vault-search|cold-brew)$/.test(location.hash))
      return true;
    // The browser decodes fragment IDs. Unknown or malformed bookmarks
    // normally leave the visitor at the top of the page.
    try {
      const target = decodeURIComponent(location.hash.slice(1));
      return /^(?:search-dial|dial-heading|dial-help|demo|sample-vault(?:-search)?|open-graph|first-task|showcase|claim|install(?:-shell|-claude-code|-cursor|-vscode)?|updates|links|community|release)$/.test(
        target,
      );
    } catch {
      return false;
    }
  }
  const vaultPage = /^\/reliquary-tc\/?$/.test(location.pathname);
  const vault = vaultPage && matchMedia('(max-width: 800px)').matches;
  const summit = hero && (vaultPage ? !jumpsPastVault() : !location.hash);
  function preloadImage(href, priority) {
    const poster = document.createElement('link');
    poster.rel = 'preload';
    poster.as = 'image';
    poster.fetchPriority = priority;
    poster.href = href;
    document.head.append(poster);
    return poster;
  }
  if ((landing || summit) && !matchMedia('(forced-colors: active)').matches) {
    // Keep the breakpoints aligned with Dawn, ProjectHorizon, ProjectHero and PageIntro.
    const breakpoint = hero === 'directory' ? 1000 : hero === 'project' ? 800 : 760;
    const small = landing || matchMedia('(max-width: ' + breakpoint + 'px)').matches;
    const phone = matchMedia('(max-width: 480px)').matches;
    let art = summit ? 'summit' : 'obsidian';
    if (phone && playground) art = 'summit-edge';
    if (phone && vault) art = 'summit-vault';
    const primary = preloadImage(
      '/brand/' + art + (light ? '-day' : '-night') + (small ? '-small.webp' : '.webp'),
      'high',
    );
    if (vault && !matchMedia('(prefers-reduced-data: reduce)').matches) {
      // Even a low-priority dial competed with the summit at 1.6 and 4 Mbps.
      const network = navigator.connection;
      const hintDial = () =>
        preloadImage(light ? '/brand/vault-light-420.webp' : '/brand/vault-420.webp', 'low');
      if (!network) {
        // Without a bandwidth estimate, never race the summit. A fast summit
        // can still give the dial a head start before the parser reaches it.
        primary.addEventListener(
          'load',
          () => {
            if (
              document.readyState === 'loading' &&
              !document.querySelector('.dial') &&
              matchMedia('(max-width: 800px)').matches &&
              !matchMedia('(forced-colors: active), (prefers-reduced-data: reduce)').matches &&
              !jumpsPastVault()
            )
              hintDial();
          },
          { once: true },
        );
      } else if (
        // Chromium can report 10 Mbps and 4g before measuring a round trip.
        !network.saveData &&
        network.downlink >= 5 &&
        network.rtt > 0 &&
        network.rtt <= 200 &&
        (network.effectiveType === undefined || network.effectiveType === '4g')
      ) {
        hintDial();
      }
    }
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) restore();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) restore();
  });
  // The header can be interactive before deferred page scripts finish loading.
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element && event.target.closest('#theme-toggle'))) return;
    light = !light;
    // A page snapshot can swallow a second tap or the first click in an open lab.
    // Keep the switch animation but apply the palette immediately in those cases.
    if (
      document.startViewTransition &&
      !document.querySelector('.lab[open] iframe') &&
      !matchMedia('(max-width: 800px), (any-pointer: coarse)').matches &&
      matchMedia('(prefers-reduced-motion: no-preference)').matches
    ) {
      // Resizing during capture can invalidate the snapshot. Keep the latest
      // choice even if the browser has to skip the crossfade.
      document.startViewTransition(apply).ready.catch(() => {
        if (root.dataset.theme !== (light ? 'light' : 'dark')) apply();
      });
    } else {
      apply();
    }
    try {
      localStorage.setItem(key, light ? 'light' : 'dark');
    } catch {
      // The switch still works on this page if browser storage is disabled.
    }
  });
})();
