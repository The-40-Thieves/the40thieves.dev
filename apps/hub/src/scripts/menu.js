// Collapse the fallback navigation before the browser lays out the main content.
(() => {
  const menu = document.querySelector('.menu-toggle');
  const header = document.querySelector('.masthead');
  if (!(menu instanceof HTMLButtonElement) || !header) return;
  const close = () => menu.setAttribute('aria-expanded', 'false');
  menu.addEventListener('click', () =>
    menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true')),
  );
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      close();
      menu.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && !menu.contains(event.target)) close();
  });
  header.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && !header.contains(event.relatedTarget)) close();
  });
  matchMedia('(max-width: 960px)').addEventListener('change', close);
  menu.hidden = false;
})();
