for (const stage of document.querySelectorAll<HTMLElement>('[data-landscape]')) {
  const hero = stage.closest('.hero') ?? stage;
  const masthead = document.querySelector('.masthead');
  if (masthead && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      ([entry]) => {
        masthead.classList.toggle('compact', entry.boundingClientRect.bottom <= 82);
      },
      { rootMargin: '-82px 0px 0px' },
    );
    observer.observe(stage);
  }
  const dial = stage.querySelector<HTMLElement>('.dial');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const route = hero.querySelector('.route');
  const clamp = (value: number) => Math.min(1, Math.max(-1, value));
  let frame = 0;
  function rest() {
    cancelAnimationFrame(frame);
    stage.classList.remove('tracking');
    stage.style.removeProperty('--wind');
    stage.style.removeProperty('--lift');
    dial?.style.removeProperty('--drift-x');
    dial?.style.removeProperty('--drift-y');
    dial?.style.removeProperty('--bearing');
    dial?.dispatchEvent(new Event('dial-change'));
  }

  stage.addEventListener('pointermove', ({ pointerType, clientX, clientY, target }) => {
    if (
      pointerType === 'touch' ||
      !motion.matches ||
      stage.hasAttribute('data-paused') ||
      (target instanceof Element && target.closest('dialog'))
    )
      return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const bounds = stage.getBoundingClientRect();
      const face = dial?.getBoundingClientRect();
      const wind = clamp((2 * (clientX - bounds.left)) / bounds.width - 1);
      stage.classList.add('tracking');
      stage.style.setProperty('--wind', wind.toFixed(3));
      stage.style.setProperty(
        '--lift',
        clamp((2 * (clientY - bounds.top)) / bounds.height - 1).toFixed(3),
      );
      if (!dial || !face) return;
      const x = clientX - face.left - face.width / 2;
      const y = clientY - face.top - face.height / 2;
      dial.style.setProperty('--drift-x', clamp(x / (face.width / 2)).toFixed(3));
      dial.style.setProperty('--drift-y', clamp(y / (face.height / 2)).toFixed(3));
      if (Math.hypot(x, y) > 8)
        dial.style.setProperty('--bearing', Math.atan2(y, x).toFixed(4) + 'rad');
      dial.dispatchEvent(new Event('dial-change'));
    });
  });
  stage.addEventListener('landscape-pause', rest);
  stage.addEventListener('pointerleave', rest);
  stage.addEventListener('pointercancel', rest);
  hero.querySelector('dialog')?.addEventListener('focusin', rest);
  motion.addEventListener('change', rest);
  hero.addEventListener('vault-recall', () => {
    if (!route || !motion.matches) return;
    hero.classList.add('travel');
    for (const animation of route.getAnimations()) {
      animation.currentTime = 0;
      animation.play();
    }
  });
}
