// A streamed response can reveal the library before the incoming fan exists.
// The homepage supplies the swatch, including on uncached history traversals.
(() => {
  const key = 'the40thieves.project-transition';
  const media = matchMedia(
    '(min-width: 801px) and (prefers-reduced-motion: no-preference) and (forced-colors: none)',
  );
  // Only a real pageswap with visible swatches writes this one-use marker.
  function paired(consume) {
    const activation = window.navigation?.activation;
    try {
      const marker = sessionStorage.getItem(key);
      if (consume && marker) sessionStorage.removeItem(key);
      return (
        media.matches &&
        activation?.from?.key &&
        activation.navigationType !== 'reload' &&
        marker === activation.from.key + '/design/library'
      );
    } catch {
      return false;
    }
  }
  if (paired(false)) {
    const fan = document.createElement('link');
    fan.rel = 'expect';
    fan.href = '#library-fan';
    fan.media = media.media;
    fan.setAttribute('blocking', 'render');
    document.head.append(fan);
  }
  // Cached documents skip the head script. Check the current visit on each reveal.
  window.addEventListener('pagereveal', ({ viewTransition }) => {
    if (!paired(true) || !viewTransition) return;
    const artwork = document.getElementById('library-fan');
    if (!artwork) return;
    // History can restore the reader deep in the resource list. Never send
    // visible swatches to an engraving outside the restored viewport.
    const box = artwork.getBoundingClientRect();
    const header = document.querySelector('.masthead')?.getBoundingClientRect();
    if (
      !box.width ||
      !box.height ||
      box.bottom <= Math.max(0, header?.bottom ?? 0) ||
      box.top >= innerHeight ||
      box.right <= 0 ||
      box.left >= innerWidth
    )
      return;
    artwork.classList.add('fan');
    const clear = () => artwork.classList.remove('fan');
    viewTransition.finished.then(clear, clear);
  });
})();
