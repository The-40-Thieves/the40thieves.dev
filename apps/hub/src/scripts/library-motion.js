// A streamed response can reveal the library before the incoming fan exists.
// The homepage supplies the swatch, including on uncached history traversals.
(() => {
  const activation = window.navigation?.activation;
  if (!activation?.from?.url || activation.navigationType === 'reload') return;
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
  // Pair the incoming engraving only for this reveal. Leave the homepage
  // swatches and the theme switch untouched, even without navigation details.
  window.addEventListener(
    'pagereveal',
    ({ viewTransition }) => {
      const artwork = document.getElementById('library-fan');
      if (!viewTransition || !artwork || !matchMedia(media).matches) return;
      artwork.classList.add('fan');
      const clear = () => artwork.classList.remove('fan');
      viewTransition.finished.then(clear, clear);
    },
    { once: true },
  );
})();
