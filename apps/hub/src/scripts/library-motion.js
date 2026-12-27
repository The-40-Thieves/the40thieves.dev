// A streamed response can reveal the library before the incoming fan exists.
// The homepage supplies the swatch, including on uncached history traversals.
(() => {
  const activation = window.navigation?.activation;
  if (activation?.navigationType === 'reload') return;
  // Older Safari can transition without the Navigation API. The referrer
  // describes the original request, so only trust it on a fresh navigation.
  let source = activation?.from?.url;
  if (!activation && performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
    source = document.referrer;
  }
  if (!source) return;
  const from = new URL(source);
  if (from.origin !== location.origin || from.pathname !== '/') return;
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
