// A streamed response can reveal the library before the incoming fan exists.
// The homepage supplies the swatch, including on uncached history traversals.
(() => {
  const activation = window.navigation?.activation;
  // Without navigation details both pages keep the ordinary page transition.
  if (!activation) return;
  document.documentElement.setAttribute('data-fan-motion', '');
  if (!activation.from?.url || activation.navigationType === 'reload') return;
  const from = new URL(activation.from.url);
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
