const PRINCIPAL_LAYERS = ['frontend', 'backend', 'bbdd'];
const LAYER_LABELS = {
  base: 'Territorios (Sistemas)',
  bbdd: 'BBDD',
  backend: 'Backend',
  frontend: 'Frontend',
};

const state = {
  raw: null,
  nodesById: new Map(),
  panzoom: null,
  lastLayout: null,
  flippedCards: new Set(), // IDs mostrando Carátula (frente)
  focusLayer: 'bbdd',
  visibleLayers: { frontend: true, backend: true, bbdd: true },
  showTx: true,
  selectedId: null,
  search: '',
};

async function init() {
  const res = await fetch('../data.json');
  if (!res.ok) throw new Error(`No se pudo cargar ../data.json (${res.status})`);
  state.raw = await res.json();
  state.raw.nodes.forEach((n) => state.nodesById.set(n.id, n));

  // Empezar con todos los sistemas principales en modo Carátula
  state.raw.nodes
    .filter((n) => n.layer === 'base' && n.type === 'system')
    .forEach((n) => state.flippedCards.add(n.id));

  initPanzoom();
  bindUI();
  renderMap();
  renderSidebar();
  resetView();
}

function initPanzoom() {
  const world = document.getElementById('cm-world');
  const wrap = document.getElementById('canvas-wrap');

  state.panzoom = Panzoom(world, {
    maxScale: 3,
    minScale: 0.35,
    excludeClass: 'cm-flip-btn',
  });

  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.panzoom.zoomWithWheel(e);
    updateZoomBadge();
  }, { passive: false });

  world.addEventListener('panzoomzoom', () => updateZoomBadge());
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target === world) clearSelection();
  });
}

function updateZoomBadge() {
  const s = state.panzoom.getScale();
  document.getElementById('zoom-badge').textContent = `Zoom: ${Math.round(s * 100)}%`;
}

function bindUI() {
  document.getElementById('btn-all-front').addEventListener('click', () => {
    state.raw.nodes
      .filter((n) => n.layer === 'base' && n.type !== 'macro-system')
      .forEach((n) => state.flippedCards.add(n.id));
    syncCardModeButtons();
    renderMap();
  });

  document.getElementById('btn-all-back').addEventListener('click', () => {
    state.flippedCards.clear();
    syncCardModeButtons();
    renderMap();
  });

  document.querySelectorAll('.layer-focus-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.focusLayer;
      state.focusLayer = state.focusLayer === layer ? null : layer;
      syncLayerButtons();
      renderMap();
    });
  });

  document.querySelectorAll('.eye-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.eyeLayer;
      const next = !state.visibleLayers[layer];
      state.visibleLayers[layer] = next;
      if (!next && state.focusLayer === layer) state.focusLayer = null;
      syncLayerButtons();
      renderMap();
    });
  });

  document.getElementById('tx-checkbox').addEventListener('change', (e) => {
    state.showTx = e.target.checked;
    renderMap();
  });

  document.getElementById('search-input').addEventListener('input', (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderSidebar();
  });

  document.getElementById('reset-btn').addEventListener('click', () => resetView());
  document.getElementById('detail-close').addEventListener('click', () => clearSelection());
}

function syncCardModeButtons() {
  const sysNodes = state.raw.nodes.filter((n) => n.layer === 'base' && n.type === 'system');
  const allFront = sysNodes.every((n) => state.flippedCards.has(n.id));
  const allBack = sysNodes.every((n) => !state.flippedCards.has(n.id));
  document.getElementById('btn-all-front').classList.toggle('active', allFront);
  document.getElementById('btn-all-back').classList.toggle('active', allBack);
}

function syncLayerButtons() {
  document.querySelectorAll('.layer-focus-btn').forEach((btn) => {
    const layer = btn.dataset.focusLayer;
    btn.classList.toggle('active', state.focusLayer === layer);
    btn.classList.toggle('hidden-layer', !state.visibleLayers[layer]);
  });
  document.querySelectorAll('.eye-btn').forEach((btn) => {
    btn.classList.toggle('off', !state.visibleLayers[btn.dataset.eyeLayer]);
  });
}

function renderMap() {
  const world = document.getElementById('cm-world');
  state.lastLayout = window.CardsRenderer.renderCardMap(world, state.raw, {
    useExistingBounds: true,
    flippedCards: state.flippedCards,
    selectedId: state.selectedId,
    focusLayer: state.focusLayer,
    visibleLayers: state.visibleLayers,
    showTx: state.showTx,
    onSelectNode: (id) => selectNode(id, false),
    onToggleCard: (id) => {
      if (state.flippedCards.has(id)) state.flippedCards.delete(id);
      else state.flippedCards.add(id);
      syncCardModeButtons();
      renderMap();
    },
    onHoverNode: (node, evt) => {
      const tip = document.getElementById('tooltip');
      if (!node || !evt) { tip.classList.add('hidden'); return; }
      const wrap = document.getElementById('canvas-wrap').getBoundingClientRect();
      tip.innerHTML = `<strong>${escapeHtml(node.label)}</strong><span>${escapeHtml(node.type)} · ${escapeHtml(node.layer)}</span>`;
      tip.style.left = `${evt.clientX - wrap.left + 14}px`;
      tip.style.top = `${evt.clientY - wrap.top + 14}px`;
      tip.classList.remove('hidden');
    },
  });
}

function revealAncestorsIfCovered(nodeId) {
  let cur = state.nodesById.get(nodeId);
  while (cur && cur.parentId) {
    state.flippedCards.delete(cur.parentId);
    cur = state.nodesById.get(cur.parentId);
  }
  syncCardModeButtons();
}

function selectNode(nodeId, focusCamera = true) {
  const node = state.nodesById.get(nodeId);
  if (!node) return;

  if (PRINCIPAL_LAYERS.includes(node.layer)) {
    revealAncestorsIfCovered(nodeId);
    state.focusLayer = node.layer;
    syncLayerButtons();
  }

  state.selectedId = nodeId;
  renderMap();
  renderSidebar();
  renderDetailPanel(node);

  if (focusCamera && state.lastLayout) {
    const wrap = document.getElementById('canvas-wrap');
    const b = state.lastLayout.bounds.get(nodeId);
    const p = state.lastLayout.positions.get(nodeId);
    const cx = b ? b.x + b.w / 2 : p ? p.x : null;
    const cy = b ? b.y + b.h / 2 : p ? p.y : null;
    if (cx !== null) {
      const scale = b ? Math.min(1.2, Math.max(0.7, wrap.clientWidth / (b.w + 180))) : 1.35;
      state.panzoom.zoom(scale, { animate: false });
      state.panzoom.pan(wrap.clientWidth / 2 / scale - cx, wrap.clientHeight / 2 / scale - cy, { animate: false });
      updateZoomBadge();
    }
  }
}

function clearSelection() {
  state.selectedId = null;
  document.getElementById('detail-panel').classList.add('hidden');
  renderMap();
  renderSidebar();
}

function resetView() {
  if (!state.lastLayout) return;
  const wrap = document.getElementById('canvas-wrap');
  const scale = Math.min(
    (wrap.clientWidth - 40) / state.lastLayout.width,
    (wrap.clientHeight - 40) / state.lastLayout.height,
    1.1
  );
  state.panzoom.zoom(scale, { animate: false });
  const tx = (wrap.clientWidth / scale - state.lastLayout.width) / 2;
  const ty = (wrap.clientHeight / scale - state.lastLayout.height) / 2;
  state.panzoom.pan(tx, ty, { animate: false });
  updateZoomBadge();
}

function renderSidebar() {
  const container = document.getElementById('entity-list');
  container.innerHTML = '';
  const q = state.search;
  ['base', 'bbdd', 'backend', 'frontend'].forEach((layer) => {
    const items = state.raw.nodes.filter((n) => {
      if (n.layer !== layer) return false;
      if (!q) return true;
      return n.label.toLowerCase().includes(q) || n.type.toLowerCase().includes(q) || (n.description || '').toLowerCase().includes(q);
    });
    if (!items.length) return;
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
  if (node.owner) badges.push(`<span class="badge">resp: ${escapeHtml(node.owner)}</span>`);
  if (node.contact) badges.push(`<span class="badge">${escapeHtml(node.contact)}</span>`);
  document.getElementById('detail-badges').innerHTML = badges.join('');

  const relItems = [];
  state.raw.edges.forEach((e) => {
    if (e.target === node.id) {
      const src = state.nodesById.get(e.source);
      if (src) relItems.push(`<li>← <button class="rel-link" data-jump="${escapeHtml(src.id)}">${escapeHtml(src.label)} [${escapeHtml(src.layer)}]</button> · ${escapeHtml(e.label)}</li>`);
    }
    if (e.source === node.id) {
      const tgt = state.nodesById.get(e.target);
      if (tgt) relItems.push(`<li>→ <button class="rel-link" data-jump="${escapeHtml(tgt.id)}">${escapeHtml(tgt.label)} [${escapeHtml(tgt.layer)}]</button> · ${escapeHtml(e.label)}</li>`);
    }
  });
  const rel = document.getElementById('detail-relations');
  rel.innerHTML = relItems.length ? `<strong>Conexiones (${relItems.length}):</strong><ul>${relItems.join('')}</ul>` : '<em>Sin conexiones directas.</em>';
  rel.querySelectorAll('.rel-link').forEach((b) => b.addEventListener('click', () => selectNode(b.dataset.jump, true)));
  panel.classList.remove('hidden');
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

init().catch((err) => { console.error(err); alert('Error: ' + err.message); });