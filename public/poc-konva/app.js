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
  stage: null,
  layers: {},
  nodesById: new Map(),
  shapesById: new Map(),
  edgeItems: [],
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

async function init() {
  const res = await fetch('../data.json');
  if (!res.ok) throw new Error(`No se pudo cargar data.json (${res.status})`);
  state.raw = await res.json();
  state.raw.nodes.forEach((n) => state.nodesById.set(n.id, n));

  initStage();
  buildBaseTerritories();
  buildTransactionsOverlay();
  buildComponentLayers();
  buildOwnersOverlay();
  bindUI();
  initMinimap();
  applyVisualState();
  renderSidebar();
  resetView(false);
}

function initStage() {
  const container = document.getElementById('konva-container');
  const stage = new Konva.Stage({
    container,
    width: container.clientWidth,
    height: container.clientHeight,
    draggable: true,
  });

  // 5 capas nativas de Konva (orden de abajo hacia arriba)
  ['base', 'tx', 'frontend', 'backend', 'bbdd', 'owners'].forEach((name) => {
    const layer = new Konva.Layer();
    stage.add(layer);
    state.layers[name] = layer;
  });

  // Zoom continuo centrado en el puntero (sin saltos ni inversiones)
  stage.on('wheel', (e) => {
    e.evt.preventDefault();
    const oldScale = stage.scaleX();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const scaleBy = 1.12;
    const direction = e.evt.deltaY > 0 ? -1 : 1;
    let newScale = direction > 0 ? oldScale * scaleBy : oldScale / scaleBy;
    newScale = Math.max(0.25, Math.min(4, newScale));

    const mousePointTo = {
      x: (pointer.x - stage.x()) / oldScale,
      y: (pointer.y - stage.y()) / oldScale,
    };

    stage.scale({ x: newScale, y: newScale });
    stage.position({
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
    });

    updateZoomUI();
    updateMinimapViewport();
  });

  stage.on('dragmove', () => updateMinimapViewport());

  stage.on('click tap', (e) => {
    if (e.target === stage) clearSelection();
  });

  window.addEventListener('resize', () => {
    stage.width(container.clientWidth);
    stage.height(container.clientHeight);
    updateMinimapViewport();
  });

  state.stage = stage;
}

function buildBaseTerritories() {
  const layer = state.layers.base;
  const styles = {
    'macro-system': {
      fill: 'rgba(30, 41, 59, 0.35)',
      stroke: '#475569',
      strokeWidth: 2,
      dash: [8, 6],
      fontSize: 14,
      textColor: '#e2e8f0',
    },
    system: {
      fill: 'rgba(30, 58, 138, 0.16)',
      stroke: '#3b82f6',
      strokeWidth: 1.5,
      dash: [],
      fontSize: 12,
      textColor: '#cbd5e1',
    },
    subsystem: {
      fill: 'rgba(59, 130, 246, 0.12)',
      stroke: '#60a5fa',
      strokeWidth: 1,
      dash: [4, 4],
      fontSize: 10.5,
      textColor: '#93c5fd',
    },
  };

  state.raw.nodes
    .filter((n) => n.layer === 'base' && n.bounds)
    .forEach((n) => {
      const st = styles[n.type] || styles.system;
      const group = new Konva.Group({ x: n.bounds.x, y: n.bounds.y });

      const rect = new Konva.Rect({
        width: n.bounds.w,
        height: n.bounds.h,
        cornerRadius: 10,
        fill: st.fill,
        stroke: st.stroke,
        strokeWidth: st.strokeWidth,
        dash: st.dash,
      });

      const text = new Konva.Text({
        x: 12,
        y: n.type === 'macro-system' ? 10 : 8,
        text: n.label,
        fontSize: st.fontSize,
        fontStyle: 'bold',
        fontFamily: 'system-ui, sans-serif',
        fill: st.textColor,
      });

      group.add(rect, text);
      group.on('click tap', (e) => {
        e.cancelBubble = true;
        selectNode(n.id, false);
      });
      group.on('mousemove', (e) => showTooltip(n, e.evt));
      group.on('mouseleave', hideTooltip);

      layer.add(group);
      state.shapesById.set(n.id, { group, borderShape: rect, baseStroke: st.stroke, baseStrokeWidth: st.strokeWidth, text });
    });

  layer.batchDraw();
}

function buildComponentLayers() {
  const palette = {
    frontend: { fill: '#0369a1', stroke: '#38bdf8', radius: 6 },
    backend: { fill: '#6b21a8', stroke: '#c084fc', radius: 6 },
    etl_job: { fill: '#7c2d12', stroke: '#fb923c', radius: 12 },
    bbdd: { fill: '#065f46', stroke: '#34d399', radius: 2 },
  };

  state.raw.nodes
    .filter((n) => PRINCIPAL_LAYERS.includes(n.layer) && n.position)
    .forEach((n) => {
      const layer = state.layers[n.layer];
      const pal = palette[n.type === 'etl_job' ? 'etl_job' : n.layer];
      const group = new Konva.Group({ x: n.position.x, y: n.position.y });

      let borderShape;
      if (n.type === 'etl_job') {
        borderShape = new Konva.Line({
          points: [
            -NODE_W / 2 + 8, -NODE_H / 2 - 2,
            NODE_W / 2 - 8, -NODE_H / 2 - 2,
            NODE_W / 2, 0,
            NODE_W / 2 - 8, NODE_H / 2 + 2,
            -NODE_W / 2 + 8, NODE_H / 2 + 2,
            -NODE_W / 2, 0,
          ],
          closed: true,
          fill: pal.fill,
          stroke: pal.stroke,
          strokeWidth: 1.5,
        });
      } else {
        borderShape = new Konva.Rect({
          x: -NODE_W / 2,
          y: -NODE_H / 2,
          width: NODE_W,
          height: NODE_H,
          cornerRadius: pal.radius,
          fill: pal.fill,
          stroke: pal.stroke,
          strokeWidth: 1.5,
        });
      }

      const text = new Konva.Text({
        x: -NODE_W / 2 + 4,
        y: -NODE_H / 2,
        width: NODE_W - 8,
        height: NODE_H,
        text: n.label,
        fontSize: 9.5,
        fontStyle: 'bold',
        fontFamily: 'system-ui, sans-serif',
        fill: '#f8fafc',
        align: 'center',
        verticalAlign: 'middle',
        listening: false,
      });

      group.add(borderShape, text);
      group.on('click tap', (e) => {
        e.cancelBubble = true;
        selectNode(n.id, false);
      });
      group.on('mousemove', (e) => showTooltip(n, e.evt));
      group.on('mouseleave', hideTooltip);

      layer.add(group);
      state.shapesById.set(n.id, { group, borderShape, baseStroke: pal.stroke, baseStrokeWidth: 1.5, text });
    });

  PRINCIPAL_LAYERS.forEach((l) => state.layers[l].batchDraw());
}

function buildTransactionsOverlay() {
  const layer = state.layers.tx;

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

    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const offset = Math.min(28, dist * 0.1);
    const cx = mx - (dy / dist) * offset;
    const cy = my + (dx / dist) * offset;

    const endDist = Math.hypot(x2 - cx, y2 - cy) || 1;
    const pad = 26;
    const tx = x2 - ((x2 - cx) / endDist) * pad;
    const ty = y2 - ((y2 - cy) / endDist) * pad;

    const group = new Konva.Group({ listening: false });

    const arrow = new Konva.Arrow({
      points: [x1, y1, cx, cy, tx, ty],
      tension: 0.45,
      stroke: '#f59e0b',
      fill: '#f59e0b',
      strokeWidth: 1.6,
      dash: [5, 3],
      pointerLength: 7,
      pointerWidth: 6,
      listening: false,
    });

    const lblX = 0.25 * x1 + 0.5 * cx + 0.25 * tx;
    const lblY = 0.25 * y1 + 0.5 * cy + 0.25 * ty;

    const label = new Konva.Label({ x: lblX, y: lblY, listening: false });
    label.add(new Konva.Tag({ fill: '#0b1120', opacity: 0.88, cornerRadius: 3 }));
    const labelText = new Konva.Text({
      text: e.label,
      fontSize: 8.5,
      fontFamily: 'system-ui, sans-serif',
      fill: '#fde68a',
      padding: 2,
    });
    label.add(labelText);
    label.offsetX(label.width() / 2);
    label.offsetY(label.height() / 2);

    group.add(arrow, label);
    layer.add(group);
    state.edgeItems.push({ edge: e, src, tgt, group, label });
  });

  layer.batchDraw();
}

function buildOwnersOverlay() {
  const layer = state.layers.owners;
  state.raw.nodes
    .filter((n) => n.layer === 'base' && n.bounds && (n.owner || n.description))
    .forEach((n) => {
      const b = n.bounds;
      const ownerLine = [n.owner, n.contact].filter(Boolean).join(' · ') || 'Sin responsable';
      const shortDesc = n.description
        ? (n.description.length > 52 ? n.description.slice(0, 51) + '…' : n.description)
        : '';
      const w = Math.min(b.w - 20, Math.max(150, Math.max(ownerLine.length, shortDesc.length) * 5.1 + 16));
      const h = shortDesc ? 30 : 18;
      const g = new Konva.Group({ x: b.x + b.w - w - 10, y: b.y + 6, listening: false });
      g.add(new Konva.Rect({
        width: w,
        height: h,
        cornerRadius: 5,
        fill: 'rgba(15, 23, 42, 0.9)',
        stroke: 'rgba(56, 189, 248, 0.4)',
        strokeWidth: 1,
      }));
      g.add(new Konva.Text({
        x: 7,
        y: 4,
        text: ownerLine,
        fontSize: 9.5,
        fontStyle: 'bold',
        fontFamily: 'system-ui, sans-serif',
        fill: '#7dd3fc',
        width: w - 14,
        ellipsis: true,
        wrap: 'none',
      }));
      if (shortDesc) {
        g.add(new Konva.Text({
          x: 7,
          y: 16,
          text: shortDesc,
          fontSize: 8.5,
          fontFamily: 'system-ui, sans-serif',
          fill: '#cbd5e1',
          width: w - 14,
          ellipsis: true,
          wrap: 'none',
        }));
      }
      layer.add(g);
    });
  layer.batchDraw();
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
  const { focusLayer, showTx, selectedId } = state;

  // Opacidad y visibilidad nativa de cada Konva.Layer
  PRINCIPAL_LAYERS.forEach((name) => {
    const layer = state.layers[name];
    const visible = isLayerEffectivelyVisible(name);
    layer.visible(visible);
    if (visible) {
      const targetOpacity = !focusLayer || focusLayer === name ? 1 : 0.14;
      layer.opacity(targetOpacity);
    }
    layer.batchDraw();
  });

  // Resaltado del nodo seleccionado
  state.shapesById.forEach(({ borderShape, baseStroke, baseStrokeWidth }, id) => {
    const selected = id === selectedId;
    borderShape.stroke(selected ? '#fde047' : baseStroke);
    borderShape.strokeWidth(selected ? 3 : baseStrokeWidth);
  });
  state.layers.base.batchDraw();
  PRINCIPAL_LAYERS.forEach((l) => state.layers[l].batchDraw());

  // Capa combinacional de transacciones
  const txLayer = state.layers.tx;
  txLayer.visible(showTx);
  if (showTx) {
    state.edgeItems.forEach(({ src, tgt, group, label }) => {
      const endpointsVisible =
        isLayerEffectivelyVisible(src.layer) && isLayerEffectivelyVisible(tgt.layer);
      group.visible(endpointsVisible);

      const touchesFocus =
        !focusLayer ||
        src.layer === focusLayer ||
        tgt.layer === focusLayer ||
        src.id === selectedId ||
        tgt.id === selectedId;
      group.opacity(touchesFocus ? 0.95 : 0.1);
      label.visible(touchesFocus && state.stage.scaleX() >= 0.65);
    });
  }
  txLayer.batchDraw();
  if (state.layers.owners) {
    state.layers.owners.visible(state.showOwners);
    state.layers.owners.batchDraw();
  }
}

function animateCameraToWorldRect(x, y, w, h, padding = 40, animate = true) {
  const stage = state.stage;
  const sw = stage.width();
  const sh = stage.height();
  const scale = Math.min((sw - padding * 2) / w, (sh - padding * 2) / h, 2.2);
  const targetX = sw / 2 - (x + w / 2) * scale;
  const targetY = sh / 2 - (y + h / 2) * scale;

  if (animate) {
    stage.to({
      x: targetX,
      y: targetY,
      scaleX: scale,
      scaleY: scale,
      duration: 0.35,
      easing: Konva.Easings.EaseInOut,
      onUpdate: () => {
        updateZoomUI();
        updateMinimapViewport();
      },
      onFinish: () => {
        updateZoomUI();
        updateMinimapViewport();
      },
    });
  } else {
    stage.position({ x: targetX, y: targetY });
    stage.scale({ x: scale, y: scale });
    updateZoomUI();
    updateMinimapViewport();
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
      animateCameraToWorldRect(node.bounds.x, node.bounds.y, node.bounds.w, node.bounds.h, 50, true);
    } else if (node.position) {
      animateCameraToWorldRect(node.position.x - 140, node.position.y - 80, 280, 160, 40, true);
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
  animateCameraToWorldRect(20, 20, 1460, 800, 30, animate);
}

function updateZoomUI() {
  const scale = state.stage.scaleX();
  document.getElementById('zoom-badge').textContent = `Zoom: ${Math.round(scale * 100)}%`;

  const showLabels = scale >= 0.65;
  PRINCIPAL_LAYERS.forEach((name) => {
    state.layers[name].getChildren().forEach((group) => {
      const txt = group.findOne('Text');
      if (txt) txt.visible(showLabels);
    });
    state.layers[name].batchDraw();
  });

  state.edgeItems.forEach(({ label, src, tgt }) => {
    const touchesFocus =
      !state.focusLayer ||
      src.layer === state.focusLayer ||
      tgt.layer === state.focusLayer ||
      src.id === state.selectedId ||
      tgt.id === state.selectedId;
    label.visible(showLabels && touchesFocus);
  });
  state.layers.tx.batchDraw();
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
    const wx = ((e.clientX - rect.left) / rect.width) * 1500;
    const wy = ((e.clientY - rect.top) / rect.height) * 840;
    const scale = state.stage.scaleX();
    state.stage.to({
      x: state.stage.width() / 2 - wx * scale,
      y: state.stage.height() / 2 - wy * scale,
      duration: 0.25,
      onUpdate: () => updateMinimapViewport(),
      onFinish: () => updateMinimapViewport(),
    });
  });
}

function updateMinimapViewport() {
  const vp = document.getElementById('minimap-vp');
  if (!vp || !state.stage) return;
  const s = state.stage.scaleX();
  const x1 = -state.stage.x() / s;
  const y1 = -state.stage.y() / s;
  const w = state.stage.width() / s;
  const h = state.stage.height() / s;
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
  alert('Error inicializando Konva: ' + err.message);
});