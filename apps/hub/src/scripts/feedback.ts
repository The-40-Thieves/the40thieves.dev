// Functional state changes precede this optional, interruptible feedback.
let active: { revert(): unknown } | undefined;
let sequence = 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
function stop() {
  sequence++;
  active?.revert();
  active = undefined;
}
reduce.addEventListener('change', stop);
document.addEventListener('landscape-pause', stop, true);
window.addEventListener('pagehide', stop);
document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return;
  const target = e.target.closest(
    '.pin, .route-study button, [data-query], .ta-add, .ta-picked button, .ta-builder-title button',
  );
  if (!target) return;
  stop();
  if (reduce.matches || target.closest('.dawn[data-paused]')) return;
  const id = sequence;
  const el = target.closest('.ta-directory, #builder')
    ? document.querySelector('#builder-title')
    : target.closest('.pin')
      ? target.querySelector('span')
      : target;
  if (!el) return;
  void import('animejs')
    .then(({ animate }) => {
      if (sequence !== id || !el.isConnected) return;
      const duration = parseFloat(getComputedStyle(el).getPropertyValue('--motion-arrival'));
      active = animate(el, {
        opacity: [0.64, 1],
        duration,
        ease: 'outQuad',
        onComplete: () => {
          if (sequence === id) stop();
        },
      });
    })
    .catch(() => {
      /* feedback is optional */
    });
});
