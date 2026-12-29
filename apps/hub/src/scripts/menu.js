// Collapse the fallback navigation before the browser lays out the main content.
(() => {
  const menu = document.querySelector('.menu-toggle');
  const header = document.querySelector('.masthead');
  const panel = document.getElementById('main-nav');
  if (!(menu instanceof HTMLButtonElement) || !header || !panel) return;
  const close = () => {
    menu.setAttribute('aria-expanded', 'false');
    menu.removeAttribute('data-scrollbar');
  };
  menu.addEventListener('click', () => {
    if (menu.getAttribute('aria-expanded') === 'true') return close();
    // Measure before the scroll lock hides a classic scrollbar.
    menu.toggleAttribute(
      'data-scrollbar',
      window.innerWidth > document.documentElement.clientWidth,
    );
    menu.setAttribute('aria-expanded', 'true');
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      close();
      menu.focus();
    }
  });
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || menu.contains(target)) return;
    if (panel.contains(target) && !target.closest('a')) return;
    close();
  });
  // The disclosure includes the toggle and its links. Exit in either
  // direction when Tab reaches a sibling control, even inside the header.
  document.addEventListener('focusin', (event) => {
    if (menu.getAttribute('aria-expanded') !== 'true') return;
    if (
      event.target instanceof Node &&
      !menu.contains(event.target) &&
      !panel.contains(event.target)
    ) {
      close();
    }
  });
  matchMedia('(max-width: 960px)').addEventListener('change', close);
  menu.hidden = false;
})();
