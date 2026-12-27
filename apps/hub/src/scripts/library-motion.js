// A streamed response can reveal the library before the incoming fan exists.
// The homepage supplies the swatch, including on uncached history traversals.
(() => {
  const activation = window.navigation?.activation;
  if (window.navigation) {
    if (!activation?.from?.url || activation.navigationType === 'reload') return;
    const from = new URL(activation.from.url);
    if (from.origin !== location.origin || from.pathname !== '/') return;
  } else {
    // Only consume a homepage swap that happened during this navigation.
    // A timestamp left by a restored page predates the next document.
    try {
      const key = 'the40thieves.library-swap';
      const swap = Number(sessionStorage.getItem(key));
      sessionStorage.removeItem(key);
      if (!(swap >= Math.floor(performance.timeOrigin) && swap <= Date.now())) return;
    } catch {
      return;
    }
  }
  const media =
    '(min-width: 801px) and (prefers-reduced-motion: no-preference) and (forced-colors: none)';
  if (!matchMedia(media).matches) return;
  const fan = document.createElement('link');
  fan.rel = 'expect';
  fan.href = '#library-fan';
  fan.media = media;
  fan.setAttribute('blocking', 'render');
  document.head.append(fan);
})();
