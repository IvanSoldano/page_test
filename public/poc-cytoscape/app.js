const LAYER_LABELS = {
  systems: 'Sistemas y Contenedores',
  db: 'Bases de Datos y Tablas',
  etl: 'Procesos ETL / CDC',
};

const state = {
  raw: null,
  cy: null,
  layers: {
    systems: true,
    db: true,
    etl: true,
  },
  selectedId: null,
  search: '',
};

async function init() {
  const res = await fetch('../data.json');
  if (!res.ok) {
    throw new Error(`No se pudo cargar data.json (${res.status})`);
  }
  state.raw = await res.json();

  const elements = buildElements(state.raw);
  state.cy = createCytoscape(elements);

  bindUI();
  applyLayerVisibility();
  renderSidebar();
  resetView(false);
}

function buildElements(data) {
  const nodes = data.nodes.map((n) => {
    const pos = n.position
      ? { x: n.position.x, y: n.position.y }
      : n.bounds
        ? { x: n.bounds.x + n.bounds.w / 2, y: n.bounds.y + n.bounds.h / 2 }
        : { x: 0, y: 0 };

    return {
      group: 'nodes',
      data: {
        id: n.id,
        label: n.label,
        type: n.type,
        layer: n.layer,
        parent: n.parentId || undefined,
        description: n.description || '',
        boundsW: n.bounds ? n.bounds.w : undefined,
        boundsH: n.bounds ? n.bounds.h : undefined,
      },
      position: pos,
    };
  });

  const edges = data.edges.map((e) => ({
    group: 'edges',
    data: {
      id: e.id,
      source: e.source,
      target: e.target,
      layer: e.layer,
      label: e.label || '',
    },
  }));

  return [...nodes, ...edges];
}

function createCytoscape(elements) {
  const cy = cytoscape({
    container: document.getElementById('cy'),
    elements,
    layout: { name: 'preset' },
    minZoom: 0.2,
    maxZoom: 2.5,
    wheelSensitivity: 0.25,
    style: [
      {
        selector: 'node',
        style: {
          label: 'data(label)',
          color: '#f1f5f9',
          'font-size': 12,
          'font-family': 'system-ui, -apple-system, sans-serif',
          'text-valign': 'center',
          'text-halign': 'center',
          'text-wrap': 'wrap',
          'text-max-width': 130,
          'background-color': '#1e293b',
          'border-width': 1.5,
          'border-color': '#475569',
        },
      },
      {
        selector: 'node[type="system"], node[type="warehouse"]',
        style: {
          shape: 'round-rectangle',
          'text-valign': 'top',
          'text-halign': 'left',
          'text-margin-x': 12,
          'text-margin-y': 16,
          'font-size': 14,
          'font-weight': 700,
          'background-color': 'rgba(30, 58, 138, 0.22)',
          'border-color': '#3b82f6',
          'border-width': 2,
          padding: 28,
          'min-width': 260,
          'min-height': 140,
        },
      },
      {
        selector: 'node[type="warehouse"]',
        style: {
          'background-color': 'rgba(14, 116, 144, 0.22)',
          'border-color': '#06b6d4',
        },
      },
      {
        selector: 'node[type="subsystem"]',
        style: {
          shape: 'round-rectangle',
          'text-valign': 'center',
          'text-halign': 'center',
          'font-size': 12,
          'font-weight': 600,
          'background-color': 'rgba(59, 130, 246, 0.18)',
          'border-color': '#60a5fa',
          'border-style': 'dashed',
          width: 220,
          height: 54,
        },
      },
      {
        selector: 'node[type="database"]',
        style: {
          shape: 'round-rectangle',
          'text-valign': 'top',
          'text-halign': 'left',
          'text-margin-x': 10,
          'text-margin-y': 14,
          'font-size': 12,
          'font-weight': 600,
          'background-color': 'rgba(6, 78, 59, 0.28)',
          'border-color': '#10b981',
          padding: 20,
          'min-width': 220,
          'min-height': 90,
        },
      },
      {
        selector: 'node[type="table"]',
        style: {
          shape: 'rectangle',
          width: 118,
          height: 38,
          'font-size': 11,
          'background-color': '#064e3b',
          'border-color': '#34d399',
        },
      },
      {
        selector: 'node[type="etl_job"]',
        style: {
          shape: 'hexagon',
          width: 120,
          height: 56,
          'font-size': 11,
          'font-weight': 600,
          'background-color': '#78350f',
          'border-color': '#f59e0b',
        },
      },
      {
        selector: 'edge',
        style: {
          width: 2,
          'curve-style': 'bezier',
          'target-arrow-shape': 'triangle',
          'arrow-scale': 0.9,
          label: 'data(label)',
          'font-size': 10,
          color: '#cbd5e1',
          'text-background-color': '#0f172a',
          'text-background-opacity': 0.85,
          'text-background-padding': 3,
          'text-rotation': 'autorotate',
          'line-color': '#64748b',
          'target-arrow-color': '#64748b',
        },
      },
      {
        selector: 'edge[layer="systems"]',
        style: {
          'line-color': '#60a5fa',
          'target-arrow-color': '#60a5fa',
        },
      },
      {
        selector: 'edge[layer="db"]',
        style: {
          'line-color': '#34d399',
          'target-arrow-color': '#34d399',
          'line-style': 'dotted',
        },
      },
      {
        selector: 'edge[layer="etl"]',
        style: {
          'line-color': '#fbbf24',
          'target-arrow-color': '#fbbf24',
          'line-style': 'dashed',
        },
      },
      {
        selector: '.highlighted',
        style: {
          'border-color': '#38bdf8',
          'border-width': 3.5,
          'overlay-color': '#38bdf8',
          'overlay-opacity': 0.14,
          'z-index': 999,
        },
      },
      {
        selector: '.zoomed-out',
        style: {
          label: '',
        },
      },
    ],
  });

  cy.on('tap', 'node', (evt) => {
    selectNode(evt.target.id(), false);
  });

  cy.on('tap', (evt) => {
    if (evt.target === cy) {
      clearSelection();
    }
  });

  cy.on('zoom', () => {
    updateZoomUI();
  });

  return cy;
}

function bindUI() {
  document.querySelectorAll('input[data-layer]').forEach((checkbox) => {
    checkbox.addEventListener('change', (e) => {
      const layer = e.target.dataset.layer;
      state.layers[layer] = e.target.checked;
      applyLayerVisibility();
    });
  });

  const searchInput = document.getElementById('search-input');
  searchInput.addEventListener('input', (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderSidebar();
  });

  document.getElementById('reset-btn').addEventListener('click', () => {
    resetView(true);
  });

  document.getElementById('detail-close').addEventListener('click', () => {
    clearSelection();
  });
}

function applyLayerVisibility() {
  const { cy, layers } = state;

  cy.batch(() => {
    cy.nodes().forEach((node) => {
      const visible = Boolean(layers[node.data('layer')]);
      node.style('display', visible ? 'element' : 'none');
    });

    cy.edges().forEach((edge) => {
      const visible = Boolean(layers[edge.data('layer')]);
      edge.style('display', visible ? 'element' : 'none');
    });
  });
}

function ensureLayerVisibleForNode(nodeId) {
  let current = state.cy.getElementById(nodeId);
  let changed = false;

  while (current && current.length > 0) {
    const layer = current.data('layer');
    if (layer && !state.layers[layer]) {
      state.layers[layer] = true;
      const checkbox = document.querySelector(`input[data-layer="${layer}"]`);
      if (checkbox) checkbox.checked = true;
      changed = true;
    }
    const parentId = current.data('parent');
    current = parentId ? state.cy.getElementById(parentId) : null;
  }

  if (changed) {
    applyLayerVisibility();
  }
}

function selectNode(nodeId, focusCamera = true) {
  ensureLayerVisibleForNode(nodeId);

  const { cy } = state;
  const node = cy.getElementById(nodeId);
  if (!node || node.empty()) return;

  cy.elements().removeClass('highlighted');
  node.addClass('highlighted');
  state.selectedId = nodeId;

  if (focusCamera) {
    const focusSet = node.union(node.descendants());
    cy.animate(
      {
        fit: {
          eles: focusSet,
          padding: 70,
        },
      },
      { duration: 350 }
    );
  }

  renderSidebar();
  renderDetailPanel(node);
}

function clearSelection() {
  state.cy.elements().removeClass('highlighted');
  state.selectedId = null;
  document.getElementById('detail-panel').classList.add('hidden');
  renderSidebar();
}

function resetView(animate = true) {
  const visible = state.cy.elements(':visible');
  if (visible.empty()) return;

  if (animate) {
    state.cy.animate({ fit: { eles: visible, padding: 40 } }, { duration: 350 });
  } else {
    state.cy.fit(visible, 40);
  }
  updateZoomUI();
}

function updateZoomUI() {
  const zoom = state.cy.zoom();
  document.getElementById('zoom-badge').textContent = `Zoom: ${Math.round(zoom * 100)}%`;

  const lowDetail = zoom < 0.65;
  state.cy.batch(() => {
    state.cy.edges().toggleClass('zoomed-out', lowDetail);
    state.cy.nodes('[type="table"]').toggleClass('zoomed-out', lowDetail);
  });
}

function renderSidebar() {
  const container = document.getElementById('entity-list');
  container.innerHTML = '';

  const query = state.search;
  const groups = ['systems', 'db', 'etl'];

  groups.forEach((layer) => {
    const items = state.raw.nodes.filter((n) => {
      if (n.layer !== layer) return false;
      if (!query) return true;
      return (
        n.label.toLowerCase().includes(query) ||
        n.type.toLowerCase().includes(query) ||
        (n.description && n.description.toLowerCase().includes(query))
      );
    });

    if (items.length === 0) return;

    const title = document.createElement('div');
    title.className = 'group-title';
    title.textContent = LAYER_LABELS[layer];
    container.appendChild(title);

    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'entity-item' + (state.selectedId === item.id ? ' active' : '');
      row.innerHTML = `
        <span>${escapeHtml(item.label)}</span>
        <span class="meta">${escapeHtml(item.type)}</span>
      `;
      row.addEventListener('click', () => selectNode(item.id, true));
      container.appendChild(row);
    });
  });
}

function renderDetailPanel(node) {
  const panel = document.getElementById('detail-panel');
  const data = node.data();

  document.getElementById('detail-title').textContent = data.label;
  document.getElementById('detail-desc').textContent = data.description || 'Sin descripción.';

  const badges = [
    `<span class="badge">tipo: ${escapeHtml(data.type)}</span>`,
    `<span class="badge">capa: ${escapeHtml(data.layer)}</span>`,
  ];
  if (data.parent) {
    const parentLabel = state.cy.getElementById(data.parent).data('label') || data.parent;
    badges.push(`<span class="badge">en: ${escapeHtml(parentLabel)}</span>`);
  }
  document.getElementById('detail-badges').innerHTML = badges.join('');

  const incoming = node.incomers('edge');
  const outgoing = node.outgoers('edge');
  const relLines = [];

  incoming.forEach((edge) => {
    const src = edge.source().data('label');
    relLines.push(`<li>← <strong>${escapeHtml(src)}</strong> (${escapeHtml(edge.data('label'))})</li>`);
  });
  outgoing.forEach((edge) => {
    const tgt = edge.target().data('label');
    relLines.push(`<li>→ <strong>${escapeHtml(tgt)}</strong> (${escapeHtml(edge.data('label'))})</li>`);
  });

  document.getElementById('detail-relations').innerHTML =
    relLines.length > 0
      ? `<strong>Relaciones (${relLines.length}):</strong><ul>${relLines.join('')}</ul>`
      : '<em>Sin relaciones directas.</em>';

  panel.classList.remove('hidden');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

init().catch((err) => {
  console.error(err);
  alert('Error inicializando el mapa: ' + err.message);
});