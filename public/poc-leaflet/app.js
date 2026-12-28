const PRINCIPAL_LAYERS = ['frontend', 'backend', 'bbdd'];

const LAYER_LABELS = {
  base: 'Territorios (Sistemas)',
  frontend: 'Frontend',
  backend: 'Backend',
  bbdd: 'BBDD',
};

const state = {
  raw: null,
  map: null,
  nodesById: new Map(),
  markersById: new Map(),
  rectsById: new Map(),
  layerGroups: {
    base: L.layerGroup(),
    frontend: L.layerGroup(),
    backend: L.layerGroup(),
    bbdd: L.layerGroup(),
    tx: L.layerGroup(),
  },
  edgeItems: [],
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

const toLatLng = (x, y) => L.latLng(-y, x);
const toBounds = (b) => L.latLngBounds([-(b.y + b.h), b.x], [-b.y, b.x + b.w]);

async function init() {
  const res = await fetch('../data.json');
  if (!res.ok) throw new Error(`No se pudo cargar data.json (${res.status})`);
  state.raw = await res.json();

  state.raw.nodes.forEach((n) => state.nodesById.set(n.id, n));

  initMap();
  buildBaseTerritories();
  buildComponentLayers();
  buildTransactionsOverlay();
  bindUI();
  initMinimap();
  applyVisualState();
  renderSidebar();
  resetView(false);
}

function initMap() {
  const map = L.map('map', {
    crs: L.CRS.Simple,
    minZoom: -1.5,
    maxZoom: 2,
    zoomSnap: 0.25,
    zoomDelta: 0.25,
    attributionControl: false,
    zoomControl: true,
  });

  // Panes para controlar orden visual (territorios < transacciones < componentes)
  map.createPane('pane-base');
  map.getPane('pane-base').style.zIndex = 200;
  map.createPane('pane-tx');
  map.getPane('pane-tx').style.zIndex = 350;
  map.createPane('pane-nodes');
  map.getPane('pane-nodes').style.zIndex = 450;

  state.layerGroups.base.addTo(map);
  PRINCIPAL_LAYERS.forEach((l) => state.layerGroups[l].addTo(map));
  state.layerGroups.tx.addTo(map);

  map.on('click', () => clearSelection());
  map.on('zoomend moveend', () => {
    updateZoomUI();
    updateMinimapViewport();
  });

  state.map = map;
}

function buildBaseTerritories() {
  const styles = {
    'macro-system': {
      color: '#475569',
      weight: 2,
      dashArray: '8 6',
      fillColor: '#1e293b',
      fillOpacity: 0.35,
    },
    system: {
      color: '#3b82f6',
      weight: 1.5,
      fillColor: '#1e3a8a',
      fillOpacity: 0.16,
    },
    subsystem: {
      color: '#60a5fa',
      weight: 1,
      dashArray: '4 4',
      fillColor: '#3b82f6',
      fillOpacity: 0.12,
    },
  };

  state.raw.nodes
    .filter((n) => n.layer === 'base' && n.bounds)
    .forEach((n) => {
      const bounds = toBounds(n.bounds);
      const rect = L.rectangle(bounds, {
        ...styles[n.type],
        pane: 'pane-base',
        interactive: true,
      });

      rect.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        selectNode(n.id, false);
      });
      rect.bindTooltip(`<strong>${escapeHtml(n.label)}</strong><br/>${escapeHtml(n.description || '')}`, {
        sticky: true,
      });

      rect.addTo(state.layerGroups.base);
      state.rectsById.set(n.id, rect);

      const labelClass =
        n.type === 'macro-system' ? 'macro' : n.type === 'subsystem' ? 'subsystem' : '';
      const labelMarker = L.marker(toLatLng(n.bounds.x + 10, n.bounds.y + 8), {
        pane: 'pane-base',
        icon: L.divIcon({
          className: `territory-label ${labelClass}`,
          html: escapeHtml(n.label),
          iconSize: null,
          iconAnchor: [0, 0],
        }),
      });

      labelMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        selectNode(n.id, false);
      });
      labelMarker.addTo(state.layerGroups.base);
    });
}

function buildComponentLayers() {
  state.raw.nodes
    .filter((n) => PRINCIPAL_LAYERS.includes(n.layer) && n.position)
    .forEach((n) => {
      const extraClass = n.type === 'etl_job' ? 'etl_job' : n.layer;
      const icon = L.divIcon({
        className: '',
        html: `<div class="node-pill ${extraClass}" data-node-id="${escapeHtml(n.id)}"><span>${escapeHtml(n.label)}</span></div>`,
        iconSize: [96, 26],
        iconAnchor: [48, 13],
      });

      const marker = L.marker(toLatLng(n.position.x, n.position.y), {
        icon,
        pane: 'pane-nodes',
      });

      marker.bindTooltip(
        `<strong>${escapeHtml(n.label)}</strong><br/><span>${escapeHtml(n.type)} · ${escapeHtml(n.layer)}</span>`,
        { direction: 'top', offset: [0, -10] }
      );

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        selectNode(n.id, false);
      });

      marker.addTo(state.layerGroups[n.layer]);
      state.markersById.set(n.id, marker);
    });
}

function buildTransactionsOverlay() {
  state.raw.edges.forEach((e) => {
    const src = state.nodesById.get(e.source);
    const tgt = state.nodesById.get(e.target);
    if (!src || !tgt || !src.position || !tgt.position) return;

    const p1 = toLatLng(src.position.x, src.position.y);
    const p2 = toLatLng(tgt.position.x, tgt.position.y);

    const line = L.polyline([p1, p2], {
      color: '#f59e0b',
      weight: 1.6,
      opacity: 0.75,
      dashArray: '5 4',
      pane: 'pane-tx',
      interactive: false,
    });

    const mid = L.latLng((p1.lat + p2.lat) / 2, (p1.lng + p2.lng) / 2);
    const labelMarker = L.marker(mid, {
      pane: 'pane-tx',
      interactive: false,
      icon: L.divIcon({
        className: '',
        html: `<div class="edge-label">${escapeHtml(e.label)} →</div>`,
        iconSize: null,
        iconAnchor: [30, 9],
      }),
    });

    state.edgeItems.push({ edge: e, src, tgt, line, labelMarker });
  });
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
  const { map, focusLayer, showTx, selectedId } = state;

  PRINCIPAL_LAYERS.forEach((layer) => {
    const group = state.layerGroups[layer];
    if (isLayerEffectivelyVisible(layer)) {
      if (!map.hasLayer(group)) map.addLayer(group);
    } else {
      if (map.hasLayer(group)) map.removeLayer(group);
    }
  });

  state.markersById.forEach((marker, id) => {
    const node = state.nodesById.get(id);
    const el = marker.getElement()?.querySelector('.node-pill');
    if (!el || !node) return;

    const isFocused = !focusLayer || node.layer === focusLayer || id === selectedId;
    el.classList.toggle('dimmed', !isFocused);
    el.classList.toggle('highlighted', id === selectedId);
  });

  state.layerGroups.tx.clearLayers();
  if (showTx) {
    state.edgeItems.forEach(({ src, tgt, line, labelMarker }) => {
      const endpointsVisible =
        isLayerEffectivelyVisible(src.layer) && isLayerEffectivelyVisible(tgt.layer);
      if (!endpointsVisible) return;

      const touchesFocus =
        src.layer === focusLayer ||
        tgt.layer === focusLayer ||
        src.id === selectedId ||
        tgt.id === selectedId;

      line.setStyle({ opacity: touchesFocus ? 0.85 : 0.12 });
      line.addTo(state.layerGroups.tx);
      labelMarker.addTo(state.layerGroups.tx);

      const lblEl = labelMarker.getElement()?.querySelector('.edge-label');
      if (lblEl) lblEl.classList.toggle('dimmed', !touchesFocus);
    });
  }
}

function selectNode(nodeId, focusCamera = true) {
  const node = state.nodesById.get(nodeId);
  if (!node) return;

  if (PRINCIPAL_LAYERS.includes(node.layer)) {
    state.focusLayer = node.layer;
    syncLayerButtons();
  }

  state.selectedId = nodeId;
  applyVisualState();

  if (focusCamera) {
    if (node.bounds) {
      state.map.flyToBounds(toBounds(node.bounds), { padding: [50, 50], duration: 0.4 });
    } else if (node.position) {
      state.map.flyTo(toLatLng(node.position.x, node.position.y), 0.75, { duration: 0.4 });
    }
  }

  renderSidebar();
  renderDetailPanel(node);
}

function clearSelection() {
  state.selectedId = null;
  document.getElementById('detail-panel').classList.add('hidden');
  applyVisualState();
  renderSidebar();
}

function resetView(animate = true) {
  const allBounds = L.latLngBounds([-820, 20], [-20, 1480]);
  if (animate) {
    state.map.flyToBounds(allBounds, { padding: [30, 30], duration: 0.4 });
  } else {
    state.map.fitBounds(allBounds, { padding: [30, 30] });
  }
  updateZoomUI();
  updateMinimapViewport();
}

function updateZoomUI() {
  const zoom = state.map.getZoom();
  const pct = Math.round(Math.pow(2, zoom) * 100);
  document.getElementById('zoom-badge').textContent = `Zoom: ${pct}%`;
  document.getElementById('map').classList.toggle('zoomed-out', zoom < -0.5);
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
    state.map.panTo(toLatLng(x, y));
  });
}

function updateMinimapViewport() {
  const vp = document.getElementById('minimap-vp');
  if (!vp || !state.map) return;
  const b = state.map.getBounds();
  const x1 = b.getWest();
  const y1 = -b.getNorth();
  const w = b.getEast() - b.getWest();
  const h = -b.getSouth() - y1;
  vp.setAttribute('x', x1);
  vp.setAttribute('y', y1);
  vp.setAttribute('width', Math.max(20, w));
  vp.setAttribute('height', Math.max(20, h));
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
  document.getElementById('detail-title').textContent = node.label;
  document.getElementById('detail-desc').textContent = node.description || 'Sin descripción.';

  const badges = [
    `<span class="badge">tipo: ${escapeHtml(node.type)}</span>`,
    `<span class="badge">capa: ${escapeHtml(node.layer)}</span>`,
  ];
  if (node.parentId) {
    const parent = state.nodesById.get(node.parentId);
    badges.push(`<span class="badge">en: ${escapeHtml(parent ? parent.label : node.parentId)}</span>`);
  }
  document.getElementById('detail-badges').innerHTML = badges.join('');

  const relItems = [];
  state.raw.edges.forEach((e) => {
    if (e.target === node.id) {
      const src = state.nodesById.get(e.source);
      if (src) {
        relItems.push(
          `<li>← <button class="rel-link" data-jump="${escapeHtml(src.id)}">${escapeHtml(src.label)} [${escapeHtml(src.layer)}]</button> · ${escapeHtml(e.label)}</li>`
        );
      }
    }
    if (e.source === node.id) {
      const tgt = state.nodesById.get(e.target);
      if (tgt) {
        relItems.push(
          `<li>→ <button class="rel-link" data-jump="${escapeHtml(tgt.id)}">${escapeHtml(tgt.label)} [${escapeHtml(tgt.layer)}]</button> · ${escapeHtml(e.label)}</li>`
        );
      }
    }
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
  alert('Error inicializando Leaflet: ' + err.message);
});