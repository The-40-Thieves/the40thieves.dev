import { createTimeline, stagger } from 'animejs';

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const tau = Math.PI * 2;
const mounts = new WeakMap<HTMLElement, () => void>();

// All the waypoints are in the same coordinate space as the SVG trail.
// Sampling the server's curve keeps the contours tied to real commit revisions.
function survey(path: SVGPathElement, divisions: number) {
  const length = path.getTotalLength();
  return Array.from({ length: divisions + 1 }, (_, i) => {
    const point = path.getPointAtLength((i * length) / divisions);
    return { u: i / divisions, x: point.x / 100, y: point.y / 100 };
  });
}

export function mountAtlasMotion(
  stage: HTMLElement,
  dial: HTMLElement,
  renderOpening: () => void,
  openingY?: number,
) {
  mounts.get(stage)?.();
  const layer = stage.querySelector<HTMLCanvasElement>('.contours');
  const path = stage.querySelector<SVGPathElement>('.atlas-route');
  const landscape = stage.querySelector<HTMLElement>('.scene');
  const context = layer?.getContext('2d');
  const layout = stage.querySelector<HTMLElement>('.intro-layout');
  if (!layer || !path || !context || !landscape || !layout) return;
  const canvas = layer,
    ctx = context,
    scene = landscape,
    intro = layout;
  const pins = [...stage.querySelectorAll<HTMLElement>('.pin')];
  const flashes = [...stage.querySelectorAll('.approach')]
    .map((segment, i) => ({ segment, end: Number(pins[i].dataset.x) / 100 }))
    .filter(({ segment }) => segment.classList.contains('changed'));
  const arrival = pins.map(() => ({ value: 0 }));
  const ridge = survey(path, 128);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  // Latch preference changes in the listener that also resets the artwork.
  // A scroll callback must not see a new preference and exit before cleanup.
  let allowMotion = motion.matches;
  const compact = matchMedia('(max-width: 850px)');
  const listOnly =
    stage.classList.contains('dense') ||
    !CSS.supports('top: calc(attr(data-y type(<number>)) * 1%)');
  const pose = { lift: 0, open: 0, ink: 0, unwind: 0, dissolve: 0, trace: 0, settle: 0 };
  let width = 0,
    top = 0,
    depth = 0,
    cx = 0,
    cy = 0,
    size = 0,
    distance = 1;
  const picker = stage.querySelector('select');
  const currentPin = () => (picker?.selectedIndex ?? 0) - 1;
  let selected = currentPin(),
    frame = 0,
    lastFrame = 0,
    progress = -1;
  let freshMobileVisit = openingY !== undefined;
  let restoreFrame = false;
  const pinX = (i: number) => Number(pins[i].dataset.x) / 100;
  let anchor = selected >= 0 ? pinX(selected) : 0;
  let strength = selected >= 0 ? 1 : 0;
  let drawnOpening = -1;
  let gold = '',
    red = '',
    paper = '';

  // The editor and native scroll both scrub the same timeline. Three.js consumes
  // the resulting pose in its own render loop, never two writers on one mesh.
  const releaseStart = 395;
  const releaseDuration = 215;
  const traceStart = 560;
  const traceDuration = 350;
  const sequence = createTimeline({
    id: 'Obsidian to Commit Atlas',
    autoplay: false,
    onUpdate: paint,
  })
    .add(pose, { id: 'Suspension', lift: 1, ease: 'inOutSine', duration: 620 }, 0)
    .add(pose, { id: 'Separate the rings', open: 1, ease: 'inOutSine', duration: 410 }, 0)
    .add(pose, { id: 'Etch the circles', ink: 1, ease: 'outQuad', duration: 230 }, 90)
    .add(pose, { id: 'Unroll the contours', unwind: 1, ease: 'inOutSine', duration: 445 }, 285)
    .add(
      pose,
      { id: 'Release the dial', dissolve: 1, ease: 'inOutSine', duration: releaseDuration },
      releaseStart,
    )
    .add(
      pose,
      { id: 'Trace the ridge', trace: 1, ease: 'linear', duration: traceDuration },
      traceStart,
    )
    // The pins are equally spaced across the width of the route. Keep their
    // stagger in step with the leading edge as the directory grows.
    .add(
      arrival,
      {
        id: 'Light the projects',
        value: 1,
        delay: stagger(traceDuration / pins.length),
        ease: 'outCubic',
        duration: 55,
      },
      traceStart,
    )
    .add(
      pose,
      { id: 'Settle into the landscape', settle: 1, ease: 'inOutSine', duration: 250 },
      750,
    );

  function enabled() {
    return allowMotion && !stage.hasAttribute('data-paused');
  }
  function paint() {
    if (!enabled() || !width) return;
    const small = compact.matches;
    const shiftX = small ? 0 : (width * 0.63 - cx) * pose.lift;
    const shiftY = small ? 0 : (top - cy) * pose.lift * 0.62;
    const scale = 1 - pose.open * (small ? 0.1 : 0.22);
    dial.style.transform = `translate(${String(shiftX)}px,${String(shiftY)}px) scale(${String(scale)})`;
    dial.style.opacity = String(1 - pose.dissolve);
    dial.toggleAttribute('data-dissolved', pose.dissolve === 1);
    if (drawnOpening !== pose.open) {
      drawnOpening = pose.open;
      dial.style.setProperty('--separation', String(pose.open));
      renderOpening();
    }
    stage.style.setProperty('--traced', String(pose.trace));
    // Wait until the entire changed segment clears the SVG clip. Rewinding
    // the instrument should not replay a notification the visitor has seen.
    if (!small && !listOnly) {
      for (const { segment, end } of flashes) {
        if (pose.trace >= end && !segment.hasAttribute('data-reached'))
          segment.setAttribute('data-reached', '');
      }
    }
    pins.forEach((pin, i) => {
      pin.style.setProperty('--arrival', String(0.32 + 0.68 * arrival[i].value));
    });
    const weight = 0.52 * pose.settle * strength;
    const opacity = pose.ink * (1 - pose.settle);
    const drawRoute = (small || listOnly) && pose.trace > 0;
    if (opacity < 0.001 && !weight && !drawRoute) {
      canvas.hidden = true;
      return;
    }
    canvas.hidden = false;
    ctx.clearRect(0, 0, width, top + depth);
    const x = cx + shiftX,
      y = cy + shiftY;
    const radius = size * scale * 0.43;
    const lines = small ? 9 : 17;
    // Open the rim at twelve o'clock. Each latitude travels a slightly
    // different distance before converging on the engraved ridge.
    for (let j = 0; j < lines && (opacity > 0 || weight > 0); j++) {
      const v = j / (lines - 1);
      const t = clamp(pose.unwind * 1.12 - v * 0.12);
      const arc = radius * (0.87 + 0.3 * v);
      const span = Math.sin(Math.PI * t);
      const emphasis = j % 4 === 0;
      ctx.globalAlpha = (emphasis ? 0.73 : 0.29) * Math.max(opacity, weight);
      ctx.strokeStyle = emphasis ? gold : paper;
      ctx.lineWidth = emphasis ? 1.05 : 0.65;
      ctx.beginPath();
      for (const point of ridge) {
        const { u } = point;
        const a = u * tau;
        const ringX = x - arc * Math.sin(a);
        const ringY = y - arc * (0.79 - 0.54 * t) * Math.cos(a) + arc * 0.15 * Math.sin(a);
        const delta = point.x - anchor;
        const pulse = strength ? strength * Math.exp(-delta * delta * 95) : 0;
        const ridgeY =
          top + depth * (point.y - (1 - v) * (0.115 + point.y * 0.11) * (1 - 0.78 * pulse));
        const wave =
          span * depth * (0.14 * Math.sin(6 * u + v * 1.2) + 0.034 * Math.cos(18 * u - v * 3));
        const px = mix(ringX, width * point.x, t);
        const py = mix(ringY, ridgeY, t) + wave;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    if (small && opacity > 0) {
      // Fade the unbroken lines into the paper behind the stacked headline.
      const start = cy + size * 0.4;
      const shade = ctx.createLinearGradient(0, start, 0, top + depth * 0.28);
      shade.addColorStop(0, 'transparent');
      shade.addColorStop(0.2, 'rgba(0,0,0,.93)');
      shade.addColorStop(0.72, 'rgba(0,0,0,.93)');
      shade.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.fillStyle = shade;
      ctx.fillRect(0, start, width, top + depth * 0.28 - start);
      ctx.restore();
    }
    // The compact field-note list replaces small tap targets, but its
    // contour and the selected bearing stay visible in the artwork.
    if (drawRoute) {
      ctx.globalAlpha = 0.86;
      ctx.strokeStyle = paper;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const p of ridge) {
        if (p.x > pose.trace) break;
        ctx.lineTo(p.x * width, top + p.y * depth);
      }
      ctx.stroke();
      pins.forEach((pin, i) => {
        const px = (width * Number(pin.dataset.x)) / 100;
        const py = top + (depth * Number(pin.dataset.y)) / 100;
        const intensity = i === selected ? 1 : arrival[i].value;
        ctx.fillStyle = i === selected ? red : gold;
        ctx.beginPath();
        ctx.arc(px, py, intensity * (i === selected ? 4 : 2.3), 0, tau);
        ctx.fill();
      });
    }
  }

  function seek(value: number) {
    progress = value;
    sequence.seek(value * sequence.duration, true);
    paint();
  }
  function scroll(now: number) {
    frame = 0;
    if (!enabled()) return;
    // Leave native scrolling alone. Follow precise deltas directly and limit
    // only the distance the artwork can travel in one coarse wheel step.
    const target = clamp(scrollY / distance);
    const delta = target - progress;
    const elapsed = lastFrame ? Math.min(32, now - lastFrame) : 1000 / 60;
    const step = elapsed / 400;
    const follow = !restoreFrame && Math.abs(delta) > step && scrollY < top + depth;
    restoreFrame = false;
    // Carry the contour highlight between pins as the pointer or picker moves.
    const goal = selected >= 0 ? 1 : 0;
    const x = selected >= 0 ? pinX(selected) : anchor;
    const focusChanged = strength !== goal || anchor !== x;
    if (focusChanged) {
      const ease = 1 - Math.exp(-elapsed / 60);
      anchor = !strength || Math.abs(x - anchor) < 0.001 ? x : mix(anchor, x, ease);
      strength = Math.abs(goal - strength) < 0.01 ? goal : mix(strength, goal, ease);
    }
    if (delta) seek(follow ? progress + Math.sign(delta) * step : target);
    else if (focusChanged) paint();
    lastFrame = now;
    if (follow || strength !== goal || anchor !== x) schedule();
    else lastFrame = 0;
  }
  function schedule() {
    if (!frame && enabled()) frame = requestAnimationFrame(scroll);
  }
  function measure() {
    if (!enabled()) {
      openingY = undefined;
      restoreFrame = false;
      cancelAnimationFrame(frame);
      lastFrame = frame = 0;
      sequence.pause();
      stage.removeAttribute('data-survey');
      canvas.hidden = true;
      dial.style.removeProperty('transform');
      dial.style.removeProperty('opacity');
      dial.removeAttribute('data-dissolved');
      dial.style.removeProperty('--separation');
      pins.forEach((pin) => pin.style.removeProperty('--arrival'));
      stage.style.removeProperty('--traced');
      drawnOpening = progress = -1;
      renderOpening();
      return;
    }
    if (!scene.offsetWidth) return;
    if (progress < 0) {
      strength = selected >= 0 ? 1 : 0;
      anchor = selected >= 0 ? pinX(selected) : 0;
    }
    stage.setAttribute('data-survey', '');
    width = scene.offsetWidth;
    top = scene.offsetTop;
    depth = scene.offsetHeight;
    size = dial.offsetWidth;
    cx = dial.offsetLeft + size / 2 + intro.offsetLeft;
    cy = dial.offsetTop + size / 2;
    const previousDistance = distance;
    distance = Math.max(1, top * 0.55, top + 0.88 * depth - innerHeight * 0.84 + stage.offsetTop);
    const ratio = Math.min(devicePixelRatio, compact.matches ? 1.5 : 1.25, 1920 / width);
    const w = Math.round(width * ratio),
      h = Math.round((top + depth) * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.height = String(top + depth) + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = getComputedStyle(stage);
    gold = style.getPropertyValue('--folio-gold');
    red = style.getPropertyValue('--folio-mark');
    paper = style.color;
    // Preserve the current pose during theme changes and same-size reflows.
    const target = clamp(scrollY / distance);
    // Limit cold-start catch-up to 100 ms of the 400 ms scroll response.
    // Once the swipe has passed the dial, start directly at the current pose.
    if (
      progress < 0 &&
      openingY !== undefined &&
      !location.hash &&
      target * sequence.duration < releaseStart + releaseDuration &&
      scrollY !== openingY
    ) {
      seek(target + Math.max(-0.25, Math.min(0.25, clamp(openingY / distance) - target)));
      schedule();
    } else if (progress < 0 || (!frame && previousDistance !== distance)) seek(target);
    else paint();
    openingY = undefined;
  }
  const listeners = new AbortController();
  const { signal } = listeners;
  dial.addEventListener(
    'dial-change',
    () => {
      const next = currentPin();
      if (next !== selected) {
        selected = next;
        schedule();
      }
    },
    { signal },
  );
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', measure, { signal });
  // Same-document traversal can restore the hashless entry before first load.
  window.addEventListener(
    'popstate',
    () => {
      freshMobileVisit = false;
      openingY = undefined;
      // The browser applies the persisted offset after popstate. Sample it at
      // the next paint, even when no pageshow follows this history traversal.
      restoreFrame = enabled();
      schedule();
    },
    { signal },
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      // A gesture may already have mounted the dial before the first load ends.
      if (!event.persisted && freshMobileVisit && !location.hash && frame && progress >= 0) return;
      progress = -1;
      measure();
    },
    { signal },
  );
  motion.addEventListener(
    'change',
    (event) => {
      allowMotion = event.matches;
      measure();
    },
    { signal },
  );
  const changes = new MutationObserver(measure);
  changes.observe(stage, {
    attributes: true,
    attributeFilter: ['data-paused'],
  });
  changes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  const observer = new ResizeObserver(measure);
  observer.observe(scene);
  observer.observe(intro);
  function unmount() {
    if (signal.aborted) return;
    listeners.abort();
    changes.disconnect();
    observer.disconnect();
    allowMotion = false;
    measure();
    sequence.revert();
    mounts.delete(stage);
  }
  mounts.set(stage, unmount);
  window.addEventListener(
    'pagehide',
    (event) => {
      if (!event.persisted) unmount();
    },
    { signal },
  );
  try {
    measure();
    return unmount;
  } catch (error) {
    unmount();
    throw error;
  }
}
