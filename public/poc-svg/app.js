const SVG_NS = 'http://www.w3.org/2000/svg';
const PRINCIPAL_LAYERS = ['frontend', 'backend', 'bbdd'];
const NODE_W = 104;
const NODE_H = 26;

const LAYER_LABELS = {
  base: 'Territorios (Sistemas)',
  frontend: 'Frontend',
  backend: 'Backend',
  bbdd: 'BBDD',
};

const state = {
  raw: null,
  panZoom: null,
  nodesById: new Map(),
  nodeElsById: new Map(),
  edgeEls: [],
  focusLayer: 'frontend',
  visibleLayers: {
    frontend: true,
    backend: true,
    bbdd: true,
  },
  showTx: true,
  showOwners: false,
  selectedId: null,
  search: '',
};

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  if (parent) parent.appendChild(node);
  return node;
}

async function init() {
  const res = await fetch('../data.json');
  if (!res.ok) throw new Error(`No se pudo cargar data.json (${res.status})`);
  state.raw = await res.json();
  state.raw.nodes.forEach((n) => state.nodesById.set(n.id, n));

  buildBaseTerritories();
  buildComponentLayers();
  buildTransactionsOverlay();
  buildOwnersOverlay();
  initPanZoom();
  bindUI();
  initMinimap();
  applyVisualState();
  renderSidebar();
  updateZoomUI();
  updateMinimapViewport();
}

function buildBaseTerritories() {
  const group = document.getElementById('layer-base');
  state.raw.nodes
    .filter((n) => n.layer === 'base' && n.bounds)
    .forEach((n) => {
      const cls = n.type === 'macro-system' ? 'macro' : n.type;
      const g = el('g', { class: `territory ${cls}`, 'data-node-id': n.id }, group);

      el(
        'rect',
        {
          x: n.bounds.x,
          y: n.bounds.y,
          width: n.bounds.w,
          height: n.bounds.h,
          rx: 10,
        },
        g
      );

      const t = el(
        'text',
        {
          x: n.bounds.x + 12,
          y: n.bounds.y + (n.type === 'macro-system' ? 24 : 20),
        },
        g
      );
      t.textContent = n.label;

      g.addEventListener('click', (e) => {
        e.stopPropagation();
        selectNode(n.id, false);
      });
      g.addEventListener('mousemove', (e) => showTooltip(n, e));
      g.addEventListener('mouseleave', hideTooltip);

      state.nodeElsById.set(n.id, g);
    });
}

function buildComponentLayers() {
  state.raw.nodes
    .filter((n) => PRINCIPAL_LAYERS.includes(n.layer) && n.position)
    .forEach((n) => {
      const group = document.getElementById(`layer-${n.layer}`);
      const shapeCls = n.type === 'etl_job' ? 'etl_job' : n.layer;
      const g = el(
        'g',
        {
          class: `svg-node ${shapeCls}`,
          transform: `translate(${n.position.x}, ${n.position.y})`,
          'data-node-id': n.id,
        },
        group
      );

      if (n.type === 'etl_job') {
        const hw = NODE_W / 2;
        const hh = NODE_H / 2 + 2;
        el(
          'polygon',
          {
            points: `${-hw + 8},${-hh} ${hw - 8},${-hh} ${hw},0 ${hw - 8},${hh} ${-hw + 8},${hh} ${-hw},0`,
          },
          g
        );
      } else {
        el(
          'rect',
          {
            x: -NODE_W / 2,
            y: -NODE_H / 2,
            width: NODE_W,
            height: NODE_H,
            rx: n.layer === 'bbdd' ? 2 : 6,
          },
          g
        );
      }

      const text = el(
        'text',
        {
          x: 0,
          y: 3.5,
          'text-anchor': 'middle',
        },
        g
      );
      text.textContent = n.label;

      g.addEventListener('click', (e) => {
        e.stopPropagation();
        selectNode(n.id, false);
      });
      g.addEventListener('mousemove', (e) => showTooltip(n, e));
      g.addEventListener('mouseleave', hideTooltip);

      state.nodeElsById.set(n.id, g);
    });
}

function buildTransactionsOverlay() {
  const group = document.getElementById('layer-tx');
  state.raw.edges.forEach((e) => {
    const src = state.nodesById.get(e.source);
    const tgt = state.nodesById.get(e.target);
    if (!src || !tgt || !src.position || !tgt.position) return;

    const x1 = src.position.x;
    const y1 = src.position.y;
    const x2 = tgt.position.x;
    const y2 = tgt.position.y;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;

    // Curva cuadrática suave para evitar solapamientos exactos
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const offset = Math.min(28, dist * 0.1);
    const cx = mx - (dy / dist) * offset;
    const cy = my + (dx / dist) * offset;

    // Acortar el extremo final para que la flecha no quede tapada por el nodo destino
    const endDist = Math.hypot(x2 - cx, y2 - cy) || 1;
    const pad = 26;
    const tx = x2 - ((x2 - cx) / endDist) * pad;
    const ty = y2 - ((y2 - cy) / endDist) * pad;

    const g = el('g', { class: 'svg-edge' }, group);
    el(
      'path',
      {
        d: `M ${x1} ${y1} Q ${cx} ${cy} ${tx} ${ty}`,
        'marker-end': 'url(#arrow-tx)',
      },
      g
    );

    const lblX = 0.25 * x1 + 0.5 * cx + 0.25 * tx;
    const lblY = 0.25 * y1 + 0.5 * cy + 0.25 * ty;
    const bgW = Math.max(40, e.label.length * 4.8 + 8);
    el('rect', { class: 'lbl-bg', x: lblX - bgW / 2, y: lblY - 7, width: bgW, height: 13 }, g);
    const t = el('text', { x: lblX, y: lblY + 2.5, 'text-anchor': 'middle' }, g);
    t.textContent = e.label;

    state.edgeEls.push({ edge: e, src, tgt, el: g });
  });
}

function initPanZoom() {
  state.panZoom = svgPanZoom('#map-svg', {
    viewportSelector: '#viewport',
    panEnabled: true,
    zoomEnabled: true,
    dblClickZoomEnabled: true,
    mouseWheelZoomEnabled: true,
    zoomScaleSensitivity: 0.22,
    minZoom: 0.35,
    maxZoom: 6,
    fit: true,
    center: true,
    onZoom: () => {
      updateZoomUI();
      updateMinimapViewport();
    },
    onPan: () => {
      updateMinimapViewport();
    },
  });

  document.getElementById('map-svg').addEventListener('click', () => clearSelection());
  window.addEventListener('resize', () => {
    state.panZoom.resize();
    updateMinimapViewport();
  });
}

function buildOwnersOverlay() {
  const group = document.getElementById('layer-owners');
  state.raw.nodes
    .filter((n) => n.layer === 'base' && n.bounds && (n.owner || n.description))
    .forEach((n) => {
      const b = n.bounds;
      const g = el('g', { class: 'owner-overlay' }, group);
      const ownerLine = [n.owner, n.contact].filter(Boolean).join(' · ') || 'Sin responsable';
      const shortDesc = n.description
        ? (n.description.length > 52 ? n.description.slice(0, 51) + '…' : n.description)
        : '';
      const w = Math.min(b.w - 20, Math.max(150, Math.max(ownerLine.length, shortDesc.length) * 5.1 + 16));
      const x = b.x + b.w - w - 10;
      const y = b.y + 6;
      el('rect', { x, y, width: w, height: shortDesc ? 30 : 18 }, g);
      el('text', { class: 'owner-name', x: x + 8, y: y + 12 }, g).textContent = ownerLine;
      if (shortDesc) {
        el('text', { class: 'owner-desc', x: x + 8, y: y + 24 }, g).textContent = shortDesc;
      }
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
  document.getElementById('owners-checkbox')?.addEventListener('change', (e) => {
    state.showOwners = e.target.checked;
    applyVisualState();
  });

  document.getElementById('search-input').addEventListener('input', (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderSidebar();
  });

  document.getElementById('reset-btn').addEventListener('click', () => resetView());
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
  const { focusLayer, showTx, selectedId } = state;

  PRINCIPAL_LAYERS.forEach((layer) => {
    const group = document.getElementById(`layer-${layer}`);
    group.style.display = isLayerEffectivelyVisible(layer) ? '' : 'none';
  });

  state.nodeElsById.forEach((nodeEl, id) => {
    const node = state.nodesById.get(id);
    if (!node) return;
    nodeEl.classList.toggle('highlighted', id === selectedId);
    if (node.layer !== 'base') {
      const isFocused = !focusLayer || node.layer === focusLayer || id === selectedId;
      nodeEl.classList.toggle('dimmed', !isFocused);
    }
  });

  const txGroup = document.getElementById('layer-tx');
  txGroup.style.display = showTx ? '' : 'none';
  const ownersGroup = document.getElementById('layer-owners');
  if (ownersGroup) ownersGroup.style.display = state.showOwners ? '' : 'none';
  if (showTx) {
    state.edgeEls.forEach(({ src, tgt, el: edgeEl }) => {
      const endpointsVisible =
        isLayerEffectivelyVisible(src.layer) && isLayerEffectivelyVisible(tgt.layer);
      edgeEl.style.display = endpointsVisible ? '' : 'none';

      const touchesFocus =
        !focusLayer ||
        src.layer === focusLayer ||
        tgt.layer === focusLayer ||
        src.id === selectedId ||
        tgt.id === selectedId;
      edgeEl.classList.toggle('dimmed', !touchesFocus);
    });
  }
}

function focusWorldPoint(wx, wy, targetZoom = null) {
  const sizes = state.panZoom.getSizes();
  if (targetZoom !== null) {
    state.panZoom.zoom(targetZoom);
  }
  const realZoom = state.panZoom.getSizes().realZoom;
  state.panZoom.pan({
    x: sizes.width / 2 - wx * realZoom,
    y: sizes.height / 2 - wy * realZoom,
  });
  updateZoomUI();
  updateMinimapViewport();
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
      focusWorldPoint(node.bounds.x + node.bounds.w / 2, node.bounds.y + node.bounds.h / 2, 1.25);
    } else if (node.position) {
      focusWorldPoint(node.position.x, node.position.y, 1.9);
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

function resetView() {
  state.panZoom.fit();
  state.panZoom.center();
  updateZoomUI();
  updateMinimapViewport();
}

function updateZoomUI() {
  const zoom = state.panZoom.getZoom();
  document.getElementById('zoom-badge').textContent = `Zoom: ${Math.round(zoom * 100)}%`;
  document.getElementById('map-svg').classList.toggle('zoomed-out', zoom < 0.7);
}

function showTooltip(node, evt) {
  const wrap = document.querySelector('.canvas-wrap').getBoundingClientRect();
  const tip = document.getElementById('tooltip');
  tip.innerHTML = `<strong>${escapeHtml(node.label)}</strong><span>${escapeHtml(node.type)} · ${escapeHtml(node.layer)}</span>`;
  tip.style.left = `${evt.clientX - wrap.left + 14}px`;
  tip.style.top = `${evt.clientY - wrap.top + 14}px`;
  tip.classList.remove('hidden');
}

function hideTooltip() {
  document.getElementById('tooltip').classList.add('hidden');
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
    focusWorldPoint(x, y);
  });
}

function updateMinimapViewport() {
  const vp = document.getElementById('minimap-vp');
  if (!vp || !state.panZoom) return;
  const sizes = state.panZoom.getSizes();
  const pan = state.panZoom.getPan();
  const rz = sizes.realZoom;
  const x1 = -pan.x / rz;
  const y1 = -pan.y / rz;
  const w = sizes.width / rz;
  const h = sizes.height / rz;
  vp.setAttribute('x', x1);
  vp.setAttribute('y', y1);
  vp.setAttribute('width', Math.max(20, w));
  vp.setAttribute('height', Math.max(20, h));
}

function renderSidebar() {
  const container = document.getElementById('entity-list');
  container.innerHTML = '';
  const query = state.search;
  ['base', 'frontend', 'backend', 'bbdd'].forEach((layer) => {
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
  alert('Error inicializando SVG: ' + err.message);
});