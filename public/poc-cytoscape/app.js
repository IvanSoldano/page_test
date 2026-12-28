const PRINCIPAL_LAYERS = ['frontend', 'backend', 'bbdd'];

const LAYER_LABELS = {
  base: 'Territorios (Sistemas)',
  frontend: 'Frontend',
  backend: 'Backend',
  bbdd: 'BBDD',
};

const state = {
  raw: null,
  cy: null,
  focusLayer: 'frontend',
  visibleLayers: {
    frontend: true,
    backend: true,
    bbdd: true,
  },
  showTx: true,
  selectedId: null,
  search: '',
};

async function init() {
  const res = await fetch('../data.json');
  if (!res.ok) throw new Error(`No se pudo cargar data.json (${res.status})`);
  state.raw = await res.json();

  state.cy = createCytoscape(buildElements(state.raw));
  bindUI();
  initMinimap();
  applyVisualState();
  renderSidebar();
  resetView(false);
}

function buildElements(data) {
  const nodes = data.nodes.map((n) => {
    const isBase = n.layer === 'base';
    const pos = isBase && n.bounds
      ? { x: n.bounds.x + n.bounds.w / 2, y: n.bounds.y + n.bounds.h / 2 }
      : n.position
        ? { x: n.position.x, y: n.position.y }
        : { x: 0, y: 0 };

    return {
      group: 'nodes',
      data: {
        id: n.id,
        label: n.label,
        type: n.type,
        layer: n.layer,
        parentId: n.parentId || null,
        description: n.description || '',
        w: n.bounds ? n.bounds.w : 88,
        h: n.bounds ? n.bounds.h : 30,
      },
      position: pos,
      grabbable: !isBase,
    };
  });

  const edges = data.edges.map((e) => ({
    group: 'edges',
    data: {
      id: e.id,
      source: e.source,
      target: e.target,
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
    minZoom: 0.25,
    maxZoom: 2.8,
    wheelSensitivity: 0.25,
    style: [
      {
        selector: 'node[layer="base"]',
        style: {
          shape: 'round-rectangle',
          width: 'data(w)',
          height: 'data(h)',
          label: 'data(label)',
          'text-valign': 'top',
          'text-halign': 'left',
          'text-margin-x': 12,
          'text-margin-y': 16,
          'font-family': 'system-ui, sans-serif',
          'font-weight': 700,
          'font-size': 13,
          color: '#cbd5e1',
          'z-index': 1,
        },
      },
      {
        selector: 'node[type="macro-system"]',
        style: {
          'background-color': 'rgba(30, 41, 59, 0.35)',
          'border-color': '#475569',
          'border-width': 2,
          'border-style': 'dashed',
          'font-size': 15,
          color: '#e2e8f0',
          'z-index': 1,
        },
      },
      {
        selector: 'node[type="system"]',
        style: {
          'background-color': 'rgba(30, 58, 138, 0.16)',
          'border-color': '#3b82f6',
          'border-width': 1.5,
          'z-index': 2,
        },
      },
      {
        selector: 'node[type="subsystem"]',
        style: {
          'background-color': 'rgba(59, 130, 246, 0.12)',
          'border-color': '#60a5fa',
          'border-width': 1,
          'border-style': 'dotted',
          'font-size': 11,
          'z-index': 3,
        },
      },
      {
        selector: 'node[layer!="base"]',
        style: {
          shape: 'round-rectangle',
          width: 92,
          height: 30,
          label: 'data(label)',
          'font-size': 10,
          'font-weight': 600,
          color: '#f8fafc',
          'text-valign': 'center',
          'text-halign': 'center',
          'text-wrap': 'wrap',
          'text-max-width': 84,
          'border-width': 1.5,
          'z-index': 20,
          'transition-property': 'opacity',
          'transition-duration': '180ms',
        },
      },
      {
        selector: 'node[layer="frontend"]',
        style: { 'background-color': '#0369a1', 'border-color': '#38bdf8' },
      },
      {
        selector: 'node[layer="backend"]',
        style: { 'background-color': '#6b21a8', 'border-color': '#c084fc' },
      },
      {
        selector: 'node[type="etl_job"]',
        style: { shape: 'hexagon', width: 96, height: 34 },
      },
      {
        selector: 'node[layer="bbdd"]',
        style: {
          shape: 'rectangle',
          'background-color': '#065f46',
          'border-color': '#34d399',
        },
      },
      {
        selector: 'edge',
        style: {
          width: 1.6,
          'curve-style': 'bezier',
          'target-arrow-shape': 'triangle',
          'arrow-scale': 0.8,
          'line-color': '#f59e0b',
          'target-arrow-color': '#f59e0b',
          label: 'data(label)',
          'font-size': 9,
          color: '#fde68a',
          'text-background-color': '#0b1120',
          'text-background-opacity': 0.85,
          'text-background-padding': 2,
          'text-rotation': 'autorotate',
          'z-index': 15,
          'transition-property': 'opacity',
          'transition-duration': '180ms',
        },
      },
      {
        selector: '.dimmed',
        style: {
          opacity: 0.13,
          'z-index': 10,
        },
      },
      {
        selector: 'edge.dimmed',
        style: {
          opacity: 0.1,
          label: '',
          'z-index': 9,
        },
      },
      {
        selector: '.highlighted',
        style: {
          'border-color': '#fde047',
          'border-width': 3,
          opacity: 1,
          'z-index': 999,
        },
      },
      {
        selector: '.zoomed-out',
        style: { label: '' },
      },
    ],
  });

  cy.on('tap', 'node', (evt) => {
    selectNode(evt.target.id(), false);
  });

  cy.on('tap', (evt) => {
    if (evt.target === cy) clearSelection();
  });

  cy.on('mouseover', 'node', (evt) => {
    showTooltip(evt.target, evt.renderedPosition);
  });

  cy.on('mousemove', 'node', (evt) => {
    showTooltip(evt.target, evt.renderedPosition);
  });

  cy.on('mouseout', 'node', () => {
    document.getElementById('tooltip').classList.add('hidden');
  });

  cy.on('zoom pan', () => {
    updateZoomUI();
    updateMinimapViewport();
  });

  return cy;
}

function bindUI() {
  document.querySelectorAll('.layer-focus-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.focusLayer;
      state.focusLayer = state.focusLayer === layer ? null : layer;
      applyVisualState();
      syncLayerButtons();
    });
  });

  document.querySelectorAll('.eye-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.eyeLayer;
      const next = !state.visibleLayers[layer];
      state.visibleLayers[layer] = next;
      if (!next && state.focusLayer === layer) {
        state.focusLayer = null;
      }
      applyVisualState();
      syncLayerButtons();
    });
  });

  document.getElementById('tx-checkbox').addEventListener('change', (e) => {
    state.showTx = e.target.checked;
    applyVisualState();
  });

  document.getElementById('search-input').addEventListener('input', (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderSidebar();
  });

  document.getElementById('reset-btn').addEventListener('click', () => resetView(true));
  document.getElementById('detail-close').addEventListener('click', () => clearSelection());
}

function syncLayerButtons() {
  document.querySelectorAll('.layer-focus-btn').forEach((btn) => {
    const layer = btn.dataset.focusLayer;
    btn.classList.toggle('active', state.focusLayer === layer);
    btn.classList.toggle('hidden-layer', !state.visibleLayers[layer]);
  });
  document.querySelectorAll('.eye-btn').forEach((btn) => {
    const layer = btn.dataset.eyeLayer;
    btn.classList.toggle('off', !state.visibleLayers[layer]);
  });
}

function isLayerEffectivelyVisible(layer) {
  return Boolean(state.visibleLayers[layer] || state.focusLayer === layer);
}

function applyVisualState() {
  const { cy, focusLayer, showTx, selectedId } = state;

  cy.batch(() => {
    cy.nodes('[layer!="base"]').forEach((node) => {
      const layer = node.data('layer');
      const isVisible = isLayerEffectivelyVisible(layer);
      node.style('display', isVisible ? 'element' : 'none');

      const isFocused = !focusLayer || layer === focusLayer || node.id() === selectedId;
      node.toggleClass('dimmed', !isFocused);
    });

    cy.edges().forEach((edge) => {
      const src = edge.source();
      const tgt = edge.target();
      const endpointsVisible =
        src.style('display') !== 'none' && tgt.style('display') !== 'none';
      const visible = showTx && endpointsVisible;
      edge.style('display', visible ? 'element' : 'none');

      const touchesFocus =
        src.data('layer') === focusLayer ||
        tgt.data('layer') === focusLayer ||
        src.id() === selectedId ||
        tgt.id() === selectedId;
      edge.toggleClass('dimmed', !touchesFocus);
    });
  });
}

function selectNode(nodeId, focusCamera = true) {
  const { cy } = state;
  const node = cy.getElementById(nodeId);
  if (!node || node.empty()) return;

  const layer = node.data('layer');
  if (PRINCIPAL_LAYERS.includes(layer)) {
    state.focusLayer = layer;
    syncLayerButtons();
  }

  cy.elements().removeClass('highlighted');
  node.addClass('highlighted');
  state.selectedId = nodeId;
  applyVisualState();

  if (focusCamera) {
    cy.animate({ fit: { eles: node, padding: 140 } }, { duration: 350 });
  }

  renderSidebar();
  renderDetailPanel(node);
}

function clearSelection() {
  state.cy.elements().removeClass('highlighted');
  state.selectedId = null;
  document.getElementById('detail-panel').classList.add('hidden');
  applyVisualState();
  renderSidebar();
}

function resetView(animate = true) {
  const base = state.cy.nodes('[layer="base"]');
  if (base.empty()) return;
  if (animate) {
    state.cy.animate({ fit: { eles: base, padding: 30 } }, { duration: 350 });
  } else {
    state.cy.fit(base, 30);
  }
  updateZoomUI();
  updateMinimapViewport();
}

function updateZoomUI() {
  const zoom = state.cy.zoom();
  document.getElementById('zoom-badge').textContent = `Zoom: ${Math.round(zoom * 100)}%`;

  const lowDetail = zoom < 0.65;
  state.cy.batch(() => {
    state.cy.edges().toggleClass('zoomed-out', lowDetail);
    state.cy.nodes('[layer!="base"]').toggleClass('zoomed-out', lowDetail);
  });
}

function showTooltip(node, pos) {
  const tip = document.getElementById('tooltip');
  const d = node.data();
  tip.innerHTML = `<strong>${escapeHtml(d.label)}</strong><span>${escapeHtml(d.type)} · ${escapeHtml(d.layer)}</span>`;
  tip.style.left = `${pos.x + 14}px`;
  tip.style.top = `${pos.y + 14}px`;
  tip.classList.remove('hidden');
}

function initMinimap() {
  const svg = document.getElementById('minimap-svg');
  const baseNodes = state.raw.nodes.filter((n) => n.layer === 'base' && n.bounds);
  const rects = baseNodes
    .map((n) => {
      const fill =
        n.type === 'macro-system'
          ? 'rgba(51, 65, 85, 0.35)'
          : n.type === 'system'
            ? 'rgba(59, 130, 246, 0.28)'
            : 'rgba(96, 165, 250, 0.22)';
      return `<rect x="${n.bounds.x}" y="${n.bounds.y}" width="${n.bounds.w}" height="${n.bounds.h}" fill="${fill}" stroke="#475569" stroke-width="4" rx="8" />`;
    })
    .join('');

  svg.innerHTML = `${rects}<rect id="minimap-vp" x="0" y="0" width="100" height="100" fill="rgba(56, 189, 248, 0.14)" stroke="#38bdf8" stroke-width="6" />`;

  document.getElementById('minimap').addEventListener('click', (e) => {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 1500;
    const y = ((e.clientY - rect.top) / rect.height) * 840;
    const pan = state.cy.pan();
    const zoom = state.cy.zoom();
    const w = state.cy.width();
    const h = state.cy.height();
    state.cy.animate(
      { pan: { x: w / 2 - x * zoom, y: h / 2 - y * zoom } },
      { duration: 250 }
    );
    void pan;
  });
}

function updateMinimapViewport() {
  const vp = document.getElementById('minimap-vp');
  if (!vp || !state.cy) return;
  const ext = state.cy.extent();
  vp.setAttribute('x', ext.x1);
  vp.setAttribute('y', ext.y1);
  vp.setAttribute('width', Math.max(20, ext.w));
  vp.setAttribute('height', Math.max(20, ext.h));
}

function renderSidebar() {
  const container = document.getElementById('entity-list');
  container.innerHTML = '';
  const query = state.search;
  const order = ['base', 'frontend', 'backend', 'bbdd'];

  order.forEach((layer) => {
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
      row.innerHTML = `<span>${escapeHtml(item.label)}</span><span class="meta">${escapeHtml(item.type)}</span>`;
      row.addEventListener('click', () => selectNode(item.id, true));
      container.appendChild(row);
    });
  });
}

function renderDetailPanel(node) {
  const panel = document.getElementById('detail-panel');
  const d = node.data();

  document.getElementById('detail-title').textContent = d.label;
  document.getElementById('detail-desc').textContent = d.description || 'Sin descripción.';

  const badges = [
    `<span class="badge">tipo: ${escapeHtml(d.type)}</span>`,
    `<span class="badge">capa: ${escapeHtml(d.layer)}</span>`,
  ];
  if (d.parentId) {
    const parentNode = state.cy.getElementById(d.parentId);
    const parentLabel = parentNode.nonempty() ? parentNode.data('label') : d.parentId;
    badges.push(`<span class="badge">en: ${escapeHtml(parentLabel)}</span>`);
  }
  document.getElementById('detail-badges').innerHTML = badges.join('');

  const relItems = [];
  node.incomers('edge').forEach((edge) => {
    const src = edge.source();
    relItems.push(
      `<li>← <button class="rel-link" data-jump="${escapeHtml(src.id())}">${escapeHtml(src.data('label'))} [${escapeHtml(src.data('layer'))}]</button> · ${escapeHtml(edge.data('label'))}</li>`
    );
  });
  node.outgoers('edge').forEach((edge) => {
    const tgt = edge.target();
    relItems.push(
      `<li>→ <button class="rel-link" data-jump="${escapeHtml(tgt.id())}">${escapeHtml(tgt.data('label'))} [${escapeHtml(tgt.data('layer'))}]</button> · ${escapeHtml(edge.data('label'))}</li>`
    );
  });

  const relContainer = document.getElementById('detail-relations');
  relContainer.innerHTML =
    relItems.length > 0
      ? `<strong>Conexiones (${relItems.length}):</strong><ul>${relItems.join('')}</ul>`
      : '<em>Sin conexiones directas.</em>';

  relContainer.querySelectorAll('.rel-link').forEach((btn) => {
    btn.addEventListener('click', () => selectNode(btn.dataset.jump, true));
  });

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
  alert('Error inicializando Cytoscape: ' + err.message);
});