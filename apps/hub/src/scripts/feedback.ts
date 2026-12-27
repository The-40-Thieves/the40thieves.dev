import { motionMilliseconds } from '../lib/motion-duration';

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
  // The preset and removed row can disappear before the click bubbles here.
  // The original path still includes their button, even for clicks on its SVG.
  const target = e
    .composedPath()
    .find(
      (node): node is Element =>
        node instanceof Element &&
        node.matches('.pin, .route-study button, [data-query], button[data-stack-edit]'),
    );
  if (!target) return;
  stop();
  if (reduce.matches || target.closest('.dawn[data-paused]')) return;
  const id = sequence;
  const el = target.hasAttribute('data-stack-edit')
    ? document.querySelector('#builder-title')
    : target.closest('.pin')
      ? target.querySelector('span')
      : target;
  if (!el) return;
  void import('animejs')
    .then(({ animate, cubicBezier }) => {
      if (sequence !== id || !el.isConnected) return;
      const styles = getComputedStyle(el);
      const duration = motionMilliseconds(styles.getPropertyValue('--motion-arrival'));
      // Use the same CSS curve as the raised panel and its controls.
      const curve = styles
        .getPropertyValue('--ease-glass')
        .trim()
        .match(/^cubic-bezier\(([^)]+)\)$/);
      if (!curve || duration <= 0) return;
      const points = curve[1].split(',').map(Number);
      if (points.length !== 4 || !points.every(Number.isFinite)) return;
      active = animate(el, {
        opacity: [0.64, 1],
        duration,
        ease: cubicBezier(points[0], points[1], points[2], points[3]),
        onComplete: () => {
          if (sequence === id) stop();
        },
      });
    })
    .catch(() => {
      /* feedback is optional */
    });
});
