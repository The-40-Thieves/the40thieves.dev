import cytoscape from 'cytoscape';

export function mountGraph(dialog: HTMLDialogElement) {
  const container = dialog.querySelector<HTMLElement>('#network');
  const select = dialog.querySelector('select');
  const detail = dialog.querySelector<HTMLElement>('#topic-detail');
  if (!container || !select || !detail) throw new Error('Missing sample vault controls');
  const colors = getComputedStyle(document.documentElement);
  const color = (name: string) => colors.getPropertyValue('--' + name).trim();
  const compact = container.clientWidth < 480;
  const positions = compact
    ? [
        [140, 90],
        [140, 200],
        [230, 35],
        [50, 35],
        [60, 145],
        [64, 266],
        [220, 266],
      ]
    : [
        [185, 145],
        [430, 145],
        [180, 40],
        [55, 90],
        [95, 230],
        [530, 55],
        [530, 230],
      ];
  const cy = cytoscape({
    container,
    layout: { name: 'preset', fit: false },
    autoungrabify: true,
    boxSelectionEnabled: false,
    minZoom: 0.3,
    maxZoom: 3,
    elements: [
      ...Array.from(select.options, (opt, i) => ({
        data: { id: opt.value, label: opt.text },
        position: { x: positions[i][0], y: positions[i][1] },
      })),
      ...[
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
        [1, 5],
        [1, 6],
      ].map(([source, target]) => ({ data: { source: String(source), target: String(target) } })),
    ],
    style: [
      {
        selector: 'node',
        style: {
          width: 15,
          height: 15,
          label: 'data(label)',
          'font-family': 'Inter, sans-serif',
          'font-size': 14,
          'text-wrap': 'wrap',
          'text-max-width': '110px',
          'text-valign': 'bottom',
          'text-margin-y': 7,
          'background-color': color('muted'),
          color: color('color-ink'),
          'text-outline-width': 3,
          'text-outline-color': color('color-paper'),
        },
      },
      { selector: 'edge', style: { width: 1.5, 'line-color': color('control-line') } },
      { selector: 'edge.linked', style: { 'line-color': color('accent') } },
      { selector: 'node.linked', style: { 'background-color': color('accent') } },
      {
        selector: 'node.active',
        style: { 'background-color': color('red'), width: 22, height: 22, 'font-weight': 'bold' },
      },
    ],
  });
  const highlight = () => {
    const focus = cy.getElementById(select.value);
    cy.elements().removeClass('active linked');
    focus.addClass('active');
    const related = focus
      .neighborhood()
      .addClass('linked')
      .nodes()
      .map((n) => String(n.data('label')));
    detail.textContent =
      (select.selectedOptions[0].dataset.description ?? '') +
      ' Connected to ' +
      related.join(', ') +
      '.';
  };
  function fit() {
    cy.resize();
    cy.fit(undefined, 18);
  }
  fit();
  highlight();
  cy.on('tap', 'node', (event) => {
    select.value = (event.target as cytoscape.NodeSingular).id();
    highlight();
  });
  const events = new AbortController();
  select.addEventListener(
    'change',
    () => {
      highlight();
      cy.center(cy.getElementById(select.value));
    },
    { signal: events.signal },
  );
  for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-zoom]')) {
    btn.addEventListener(
      'click',
      () => {
        if (btn.dataset.zoom === 'fit') {
          fit();
          return;
        }
        cy.zoom({
          level: cy.zoom() * (btn.dataset.zoom === 'in' ? 1.25 : 0.8),
          renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
        });
      },
      { signal: events.signal },
    );
  }
  window.addEventListener('resize', fit, { signal: events.signal });
  dialog.addEventListener(
    'close',
    () => {
      events.abort();
      cy.destroy();
    },
    { once: true },
  );
}
