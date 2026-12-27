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
// Edit handlers know whether the action ran, even when a button disappears
// or disables itself before the click reaches the document.
document.addEventListener('stack-edit', () => {
  cue(document.querySelector('#builder-title'));
});
document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return;
  const target = e.target.closest('.pin, .route-study button, [data-query]');
  if (!target) return;
  cue(target.closest('.pin') ? target.querySelector('span') : target);
});

function cue(el: Element | null) {
  stop();
  if (!el || reduce.matches || el.closest('.dawn[data-paused]')) return;
  const id = sequence;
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
}
