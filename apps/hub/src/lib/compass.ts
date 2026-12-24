import { markChanges } from './atlas-changes';
import type { createOptics } from './compass-optics';

function required<T>(item: T | null): T {
  if (item === null) throw new Error('Missing compass element');
  return item;
}

function enableReflections(stage: HTMLElement, dial: HTMLElement) {
  const button = required(stage.querySelector<HTMLButtonElement>('.live'));
  const panel = required(stage.querySelector<HTMLDetailsElement>('.map-panel'));
  const label = button.title;
  const canvas = required(dial.querySelector<HTMLCanvasElement>('canvas'));
  let optics: Awaited<ReturnType<typeof createOptics>> | undefined;
  let pending: AbortController | undefined;
  function draw() {
    if (!optics || canvas.hidden) return;
    const drift = (axis: string) => Number(dial.style.getPropertyValue('--drift-' + axis));
    const bearing =
      dial.style.getPropertyValue('--project-bearing') || dial.style.getPropertyValue('--bearing');
    optics.render(drift('x'), drift('y'), bearing ? -parseFloat(bearing) : Math.PI / 2);
  }
  function stop() {
    pending?.abort();
    pending = undefined;
    button.disabled = false;
    button.textContent = '3D';
    button.title = label;
    button.setAttribute('aria-label', label);
    canvas.hidden = true;
    button.setAttribute('aria-pressed', 'false');
    optics?.dispose();
    optics = undefined;
  }
  function fallback() {
    stop();
    button.textContent = '2D';
    button.title = '3D compass unavailable. Retry 3D';
    button.setAttribute('aria-label', button.title);
  }
  button.addEventListener('click', () => {
    if (optics) stop();
    else void start();
  });
  async function start() {
    stop();
    pending = new AbortController();
    const { signal } = pending;
    button.disabled = true;
    button.textContent = '…';
    try {
      const { createOptics } = await import('./compass-optics');
      signal.throwIfAborted();
      const ready = await createOptics(canvas, signal);
      if (signal.aborted || !panel.open) {
        ready.dispose();
        return;
      }
      optics = ready;
      canvas.hidden = false;
      draw();
      button.setAttribute('aria-pressed', 'true');
      button.disabled = false;
      button.textContent = '3D';
    } catch {
      if (!signal.aborted) fallback();
    }
  }
  panel.addEventListener('toggle', () => {
    if (!panel.open && pending && !optics) stop();
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallback();
  });
  dial.addEventListener('dial-change', draw);
  new MutationObserver(draw).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  new ResizeObserver(draw).observe(dial);
  window.addEventListener('pagehide', stop);
}

function initCompass(stage: HTMLElement) {
  const dial = required(stage.querySelector<HTMLElement>('.dial'));
  const select = required(stage.querySelector('select'));
  const panel = required(stage.querySelector<HTMLDetailsElement>('.map-panel'));
  const toggle = required(panel.querySelector('summary'));
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.querySelector('details[open]')) {
      event.stopPropagation();
      panel.open = false;
      toggle.focus();
    }
  });
  const pins = Array.from(stage.querySelectorAll<HTMLAnchorElement>('.pin'));
  markChanges(stage, pins);
  // The server's row anchors are for the script-free page. Once the compass
  // can handle a deep link, prevent a late native scroll from stealing focus.
  for (const pin of pins) {
    document.getElementById('atlas-' + pin.hash.slice('#note-'.length))?.removeAttribute('id');
  }
  const approaches = stage.querySelectorAll('.approach');
  const beam = required(stage.querySelector<HTMLElement>('.beam'));
  const engraving = required(dial.querySelector<HTMLElement>('.engraving'));
  const revision = required(engraving.querySelector<HTMLElement>('span'));
  const ridges = engraving.querySelectorAll('use');
  const task = required(stage.querySelector<HTMLElement>('.task'));
  const open = required(stage.querySelector<HTMLAnchorElement>('.open-project'));
  const initial = task.textContent;
  let angle = -Math.PI / 2;
  function orient() {
    const pin = select.value ? pins[select.selectedIndex - 1] : undefined;
    if (!pin) {
      dial.style.removeProperty('--project-bearing');
      dial.dispatchEvent(new Event('dial-change'));
      return;
    }
    const face = dial.getBoundingClientRect();
    const target = pin.getBoundingClientRect();
    // At small sizes the route becomes a list. Space its bearings evenly around the dial.
    const next = target.width
      ? Math.atan2(
          target.y + target.height / 2 - face.y - face.height / 2,
          target.x + target.width / 2 - face.x - face.width / 2,
        )
      : (2 * Math.PI * (select.selectedIndex - 1)) / pins.length - Math.PI / 2;
    angle += Math.atan2(Math.sin(next - angle), Math.cos(next - angle));
    dial.style.setProperty('--project-bearing', String(angle) + 'rad');
    dial.dispatchEvent(new Event('dial-change'));
  }
  function choose(index: number) {
    const pin = index < 0 ? undefined : pins.at(index);
    select.selectedIndex = pin ? index + 1 : 0;
    const slug = select.value;
    for (const item of pins) {
      if (item === pin) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    }
    approaches.forEach((part, i) => {
      part.classList.toggle('selected', index === i);
    });
    if (pin) {
      beam.style.left = String(pin.dataset.x) + '%';
      beam.style.top = String(pin.dataset.y) + '%';
    }
    task.dataset.update = pin?.dataset.changes ?? '';
    const link = document.querySelector<HTMLAnchorElement>('#project-' + slug + ' > .project-link');
    task.textContent = link?.querySelector('.summary')?.textContent.trim() ?? initial;
    open.href = link?.href ?? '#projects';
    open.textContent = link ? 'Open project ↗' : 'Directory ↓';
    engraving.hidden = !pin;
    revision.textContent = pin?.dataset.revision ?? '';
    for (const path of ridges) {
      if (pin) path.setAttribute('href', '#ridge-' + slug);
      else path.removeAttribute('href');
    }
    orient();
  }
  pins.forEach((pin, i) => {
    pin.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') choose(i);
    });
    pin.addEventListener('focus', () => {
      choose(i);
    });
  });
  stage.querySelectorAll('.mobile nav a').forEach((a, i) => {
    a.addEventListener('focus', () => {
      choose(i);
    });
  });
  const [prev, next] = stage.querySelectorAll<HTMLButtonElement>('.picker button');
  prev.addEventListener('click', () => {
    const index = select.selectedIndex || 1;
    choose((index - 2 + pins.length) % pins.length);
  });
  next.addEventListener('click', () => {
    choose(select.selectedIndex % pins.length);
  });
  function syncSelection() {
    choose(select.selectedIndex - 1);
  }
  select.addEventListener('change', syncSelection);
  stage.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !stage.querySelector('.legend details[open]')) choose(-1);
  });
  new ResizeObserver(orient).observe(dial);
  window.addEventListener('resize', orient);
  function restoreSelection() {
    const index = pins.findIndex(
      (p) => location.hash === '#atlas-' + p.hash.slice('#note-'.length),
    );
    if (index >= 0) {
      panel.open = true;
      choose(index);
      const target = pins[index].getClientRects().length ? pins[index] : select;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
    } else syncSelection();
  }
  window.addEventListener('pageshow', restoreSelection);
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#atlas-')) restoreSelection();
  });

  const pause = required(stage.querySelector<HTMLButtonElement>('.pause'));
  pause.addEventListener('click', () => {
    const paused = stage.toggleAttribute('data-paused');
    if (paused) stage.dispatchEvent(new Event('landscape-pause'));
    pause.title = paused ? 'Resume landscape motion' : 'Pause landscape motion';
    pause.setAttribute('aria-label', pause.title);
    required(pause.querySelector<SVGPathElement>('path')).setAttribute(
      'd',
      paused ? 'M4 2l10 6-10 6z' : 'M3 2h3v12H3zm7 0h3v12h-3z',
    );
  });
  new IntersectionObserver(([entry]) => {
    stage.toggleAttribute('data-resting', !entry.isIntersecting);
  }).observe(stage);
  const scene = required(stage.querySelector<HTMLElement>('.scene'));
  // Keep the theme switch immediate on touch. The light moves independently.
  const light = required(scene.querySelector<HTMLElement>('.sunlight'));
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  new MutationObserver(() => {
    if (!motion.matches || stage.hasAttribute('data-paused')) return;
    const daylight = document.documentElement.dataset.theme === 'light';
    for (const animation of light.getAnimations()) animation.cancel();
    light.animate(
      [
        { opacity: 0, transform: 'translateX(-60%)' },
        { opacity: 1, offset: 0.42 },
        { opacity: 0, transform: 'translateX(60%)' },
      ],
      {
        duration: parseFloat(getComputedStyle(light).getPropertyValue('--motion-reflection')),
        direction: daylight ? 'normal' : 'reverse',
        easing: 'ease-in-out',
      },
    );
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  function cancelLight() {
    for (const animation of light.getAnimations()) animation.cancel();
  }
  stage.addEventListener('landscape-pause', cancelLight);
  motion.addEventListener('change', cancelLight);
  enableReflections(stage, dial);
  required(stage.querySelector<HTMLElement>('.effects')).hidden = false;
  required(stage.querySelector<HTMLElement>('.explorer')).hidden = false;
  stage.setAttribute('data-moving', '');
  // Small screens start on the static engraving. Wake once on intentional input,
  // without scheduling a second paint during page load.
  const wake = () => stage.setAttribute('data-awake', '');
  stage.addEventListener('pointerdown', wake, { once: true, passive: true });
  stage.addEventListener('focusin', wake, { once: true });
  window.addEventListener('wheel', wake, { once: true, passive: true });
}
const stage = document.querySelector<HTMLElement>('.dawn');
if (stage?.querySelector('.atlas-choice')) initCompass(stage);
