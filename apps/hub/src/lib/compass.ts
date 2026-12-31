import { markChanges } from './atlas-changes';
import { motionMilliseconds } from './motion-duration';
import type { createInstrument } from './obsidian';

function required<T>(item: T | null): T {
  if (item === null) throw new Error('Missing compass element');
  return item;
}

function enableReflections(stage: HTMLElement, dial: HTMLElement) {
  const button = required(stage.querySelector<HTMLButtonElement>('.live'));
  const label = button.title;
  const canvas = required(dial.querySelector<HTMLCanvasElement>('canvas'));
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const desktop = matchMedia('(min-width: 851px) and (pointer: fine)');
  let optics: Awaited<ReturnType<typeof createInstrument>> | undefined;
  let pending: AbortController | undefined;
  let visible = false,
    frame = 0,
    last = 0,
    lastScrub = 0,
    time = 0,
    x = 0,
    y = 0,
    angle = 1.12;
  // Keep Three.js off the initial page load. Only a desktop pointer or explicit
  // 3D request should download the model. A manual stop always wins.
  let activation: 'idle' | 'pointer' | 'manual' = 'idle';
  function moving() {
    return motion.matches && !stage.hasAttribute('data-paused');
  }
  function draw(elapsed = 1 / 30) {
    if (!optics || !visible || document.hidden || dial.hasAttribute('data-dissolved')) return;
    const drift = (axis: string) => Number(dial.style.getPropertyValue('--drift-' + axis));
    const bearing =
      dial.style.getPropertyValue('--project-bearing') || dial.style.getPropertyValue('--bearing');
    const target = bearing ? -parseFloat(bearing) : 1.12 + 0.15 * Math.sin(time * 0.63);
    const ease = moving() ? 1 - Math.pow(1 - 0.115, elapsed * 30) : 1;
    angle += Math.atan2(Math.sin(target - angle), Math.cos(target - angle)) * ease;
    x += (drift('x') - x) * ease;
    y += (drift('y') - y) * ease;
    optics.render(time, x, y, angle, Number(dial.style.getPropertyValue('--separation')));
  }
  function renderAt(now: number) {
    const elapsed = last ? Math.min(0.08, Math.max(0, now - last) / 1000) : 0;
    last = now;
    time += elapsed;
    draw(elapsed);
  }
  function animate(now: number) {
    frame = 0;
    if (!optics || !visible || document.hidden) return;
    // A frame can observe the new media preference before the change event.
    // Run the same teardown even if the render loop is the first to see it.
    if (!moving()) {
      sync();
      return;
    }
    // The timeline paints the moving rings. Only take over when it rests.
    if (now - lastScrub >= 32 && (!last || now - last >= 1000 / 31)) renderAt(now);
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    lastScrub = last = frame = 0;
    if (activation === 'pointer' && (!desktop.matches || !motion.matches)) {
      activation = 'idle';
      stop();
    }
    if (!visible || document.hidden || dial.hasAttribute('data-dissolved')) return;
    if (
      !optics &&
      !pending &&
      activation === 'pointer' &&
      moving() &&
      desktop.matches &&
      !(navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
    ) {
      void start();
    }
    optics?.resize();
    draw();
    if (optics && moving()) frame = requestAnimationFrame(animate);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    pending?.abort();
    pending = undefined;
    button.textContent = '3D';
    button.title = label;
    button.setAttribute('aria-label', label);
    canvas.hidden = true;
    button.setAttribute('aria-pressed', 'false');
    optics?.dispose();
    optics = undefined;
  }
  function fallback() {
    activation = 'manual';
    stop();
    button.textContent = '2D';
    button.title = '3D instrument unavailable. Retry 3D';
    button.setAttribute('aria-label', button.title);
  }
  button.addEventListener('click', () => {
    activation = 'manual';
    if (optics || pending) stop();
    else void start();
  });
  async function start() {
    pending = new AbortController();
    const { signal } = pending;
    button.title = label;
    button.textContent = '…';
    button.setAttribute('aria-label', 'Cancel 3D instrument loading');
    try {
      const { createInstrument } = await import('./obsidian');
      signal.throwIfAborted();
      const ready = await createInstrument(canvas, signal);
      if (signal.aborted) {
        ready.dispose();
        return;
      }
      optics = ready;
      pending = undefined;
      canvas.hidden = false;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', 'true');
      button.textContent = '3D';
      sync();
    } catch {
      if (!signal.aborted) fallback();
    }
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallback();
  });
  dial.addEventListener('dial-change', () => {
    if (!frame) draw();
  });
  function engage(event: Event) {
    if (event.target instanceof Element && event.target.closest('.effects')) return;
    if (activation !== 'idle' || !desktop.matches || !moving()) return;
    activation = 'pointer';
    sync();
  }
  stage.addEventListener('wheel', engage, { passive: true });
  stage.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') engage(event);
  });
  new MutationObserver(sync).observe(dial, {
    attributes: true,
    attributeFilter: ['data-dissolved'],
  });
  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  new MutationObserver(sync).observe(stage, { attributes: true, attributeFilter: ['data-paused'] });
  new ResizeObserver(sync).observe(dial);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(dial);
  motion.addEventListener('change', sync);
  desktop.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', sync);
  // Share the browser's frame timestamp with the reflection loop. Keep the
  // WebGL budget at 30 fps while the lighter contours follow every frame.
  return () => {
    if (!optics || !visible || document.hidden) return;
    lastScrub = Number(document.timeline.currentTime ?? performance.now());
    if (!moving() || !last || lastScrub - last >= 1000 / 31) renderAt(lastScrub);
  };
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
  const commit = required(task.querySelector('code'));
  const description = required(task.querySelector('span'));
  const initial = description.textContent;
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
    description.textContent = link?.querySelector('.summary')?.textContent.trim() ?? initial;
    open.href = link?.href ?? '#projects';
    engraving.hidden = !pin;
    revision.textContent = pin?.dataset.revision ?? '';
    commit.textContent = revision.textContent;
    for (const path of ridges) {
      if (pin) path.setAttribute('href', '#ridge-' + slug);
      else path.removeAttribute('href');
    }
    orient();
  }
  pins.forEach((pin, i) => {
    // Resizing or scrolling can move a pin under a stationary mouse. Only
    // actual pointer movement should replace a keyboard or picker selection.
    pin.addEventListener('pointermove', (event) => {
      if (
        (event.pointerType === 'mouse' || event.pointerType === 'pen') &&
        select.selectedIndex !== i + 1
      )
        choose(i);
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
  });
  new IntersectionObserver(([entry]) => {
    stage.toggleAttribute('data-resting', !entry.isIntersecting);
  }).observe(stage);
  const scene = required(stage.querySelector<HTMLElement>('.scene'));
  // Keep the theme switch immediate on touch. The light moves independently.
  const light = required(scene.querySelector<HTMLElement>('.sunlight'));
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let wasDaylight = document.documentElement.dataset.theme === 'light';
  new MutationObserver(() => {
    const daylight = document.documentElement.dataset.theme === 'light';
    // A history restore can reapply the same theme. Track changes even
    // while paused so resuming never replays a suppressed transition.
    if (daylight === wasDaylight) return;
    wasDaylight = daylight;
    if (!motion.matches || stage.hasAttribute('data-paused')) return;
    for (const animation of light.getAnimations()) animation.cancel();
    const duration = motionMilliseconds(
      getComputedStyle(light).getPropertyValue('--motion-reflection'),
    );
    if (!duration) return;
    light.animate(
      [
        { opacity: 0, transform: 'translateX(-60%)' },
        { opacity: 1, offset: 0.42 },
        { opacity: 0, transform: 'translateX(60%)' },
      ],
      {
        duration,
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
  const renderOpening = enableReflections(stage, dial);
  // Without a timeline (missing chunk or canvas), the full SVG is visible.
  function showStaticRoute() {
    stage.removeAttribute('data-survey');
    for (const segment of stage.querySelectorAll('.approach.changed'))
      segment.setAttribute('data-reached', '');
  }
  const startTimeline = (openingY?: number) => {
    if (!motion.matches) {
      // Leave the static route intact. Only the timeline should mark arrivals.
      // The timeline manages later preference changes once mounted.
      motion.addEventListener(
        'change',
        () => {
          // Resume from the current mobile pose, even after a long static scroll.
          startTimeline(openingY === undefined ? undefined : scrollY);
        },
        { once: true },
      );
      return;
    }
    void import('./atlas-motion')
      .then(({ mountAtlasMotion }) => {
        if (!mountAtlasMotion(stage, dial, renderOpening, openingY)) showStaticRoute();
      })
      .catch(showStaticRoute);
  };
  if (matchMedia('(max-width: 850px)').matches) {
    // Keep the static instrument, picker and navigation available while the poster loads.
    // A gesture starts the timeline immediately. Otherwise wait for the first idle frame.
    // Retain the visible pose while the chunk loads, even if the idle import wins
    // the race with the first swipe. Restores and hash jumps seek immediately.
    const navigation = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    const openingY = navigation?.type === 'navigate' && !location.hash ? scrollY : undefined;
    const listeners = new AbortController();
    const begin = () => {
      if (listeners.signal.aborted) return;
      listeners.abort();
      startTimeline(openingY);
    };
    const afterLoad = () => {
      requestAnimationFrame(() => {
        if (typeof requestIdleCallback === 'function')
          requestIdleCallback(begin, { timeout: 1000 });
        else requestAnimationFrame(begin);
      });
    };
    const signal = listeners.signal;
    window.addEventListener('scroll', begin, { passive: true, signal });
    stage.addEventListener('pointerdown', begin, { passive: true, signal });
    stage.addEventListener('focusin', begin, { signal });
    if (document.readyState === 'complete') afterLoad();
    else window.addEventListener('load', afterLoad, { once: true, signal });
  } else startTimeline();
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
// Check the exact poster CSS selected, sharing the browser's image cache.
// A failed theme or viewport variant must not leave the heading blank.
const poster = stage?.querySelector<HTMLElement>('.bezel');
const fallback = poster?.querySelector('span');
if (poster && fallback) {
  const image = new Image();
  image.onload = () => {
    fallback.hidden = true;
  };
  image.onerror = () => {
    fallback.hidden = false;
  };
  const check = () => {
    const src = getComputedStyle(poster).backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
    if (!src) fallback.hidden = false;
    else if (image.src !== src) image.src = src;
  };
  new MutationObserver(check).observe(document.documentElement, {
    attributeFilter: ['data-theme'],
  });
  matchMedia('(max-width: 850px)').addEventListener('change', check);
  check();
}
if (stage?.querySelector('.atlas-choice')) initCompass(stage);
