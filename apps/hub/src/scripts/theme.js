// Apply the saved palette before the first paint, including on full-page navigations.
(() => {
  const key = 'the40thieves.theme';
  const root = document.documentElement;
  const tint = document.querySelector('meta[name="theme-color"]');
  // Transitions paint asynchronously. Every click must toggle the latest choice.
  let light = root.dataset.theme === 'light';
  function apply() {
    root.dataset.theme = light ? 'light' : 'dark';
    tint.content = light ? '#fffefa' : '#080a0d';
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
    if (
      document.startViewTransition &&
      matchMedia('(prefers-reduced-motion: no-preference)').matches
    ) {
      document.startViewTransition(apply);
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
