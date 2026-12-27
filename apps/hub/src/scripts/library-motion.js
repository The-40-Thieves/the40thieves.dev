// A streamed response can reveal the library before the incoming fan exists.
// Only a forward navigation from the homepage has a swatch to pair with.
(() => {
  const activation = window.navigation?.activation;
  if (activation?.navigationType !== 'push' || !activation.from?.url) return;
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
