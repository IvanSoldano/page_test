const SVG_NS = 'http://www.w3.org/2000/svg';
const DRAFT_KEY = 'poc_editor_scenetree_draft_v1';
const TYPE_OPTIONS = ['macro-system', 'system', 'subsystem', 'app', 'service', 'etl_job', 'table'];
const LAYER_OPTIONS = ['base', 'frontend', 'backend', 'bbdd'];

const state = {
  nodes: [],
  edges: [],
  selectedId: null,
  collapsed: new Set(),
  search: '',
  pvFocus: 'all',
  pvShowTx: true,
  pvShowOwners: true,
};

async function init() {
  bindToolbar();
  bindTreeButtons();
  bindPreviewControls();

  const saved = loadDraft();
  if (saved) {
    state.nodes = saved.nodes;
    state.edges = saved.edges;
    setDraftStatus('Borrador local recuperado');
  } else {
    await loadFromRepo();
  }
  if (state.nodes.length > 0 && !state.selectedId) state.selectedId = state.nodes[0].id;
  renderAll();
}

async function loadFromRepo() {
  const res = await fetch('../data.json');
  if (!res.ok) throw new Error(`No se pudo cargar ../data.json (${res.status})`);
  ingestData(await res.json());
  saveDraft();
  setDraftStatus('Cargado desde ../data.json');
  toast('Cargado desde ../data.json');
}

function ingestData(data) {
  state.nodes = (data.nodes || []).map((n) => ({
    id: String(n.id),
    label: String(n.label || n.id),
    type: n.type || (n.layer === 'base' ? 'system' : 'service'),
    layer: LAYER_OPTIONS.includes(n.layer) ? n.layer : 'base',
    parentId: n.parentId || null,
    description: n.description || '',
  }));
  state.edges = (data.edges || []).map((e, i) => ({
    id: String(e.id || `tx-${i + 1}`),
    source: String(e.source),
    target: String(e.target),
    label: e.label || '',
  }));
  state.selectedId = state.nodes[0]?.id || null;
}

function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ nodes: state.nodes, edges: state.edges }));
    const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setDraftStatus(`Guardado local (${t})`);
  } catch {
    setDraftStatus('Sin almacenamiento local');
  }
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return Array.isArray(p.nodes) && Array.isArray(p.edges) ? p : null;
  } catch { return null; }
}

function setDraftStatus(text) { document.getElementById('draft-status').textContent = text; }

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 2200);
}

function bindToolbar() {
  document.getElementById('btn-load-repo').addEventListener('click', async () => {
    if (!confirm('¿Reemplazar el borrador actual por ../data.json?')) return;
    await loadFromRepo();
    renderAll();
  });
  document.getElementById('btn-import').addEventListener('click', () => document.getElementById('file-input').click());
  document.getElementById('file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      ingestData(JSON.parse(await file.text()));
      saveDraft();
      renderAll();
      toast(`Importado: ${file.name}`);
    } catch (err) {
      alert('JSON inválido: ' + err.message);
    } finally { e.target.value = ''; }
  });
  document.getElementById('btn-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(JSON.stringify(buildExportObject(), null, 2));
    toast('JSON copiado al portapapeles');
  });
  document.getElementById('btn-download').addEventListener('click', () => {
    const mode = document.getElementById('export-mode').value;
    const blob = new Blob([JSON.stringify(buildExportObject(), null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = mode === 'semantic' ? 'data-semantic.json' : 'data.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`Descargado ${a.download}`);
  });
  document.getElementById('validation-pill').addEventListener('click', () => {
    document.getElementById('warnings-drawer').classList.toggle('hidden');
  });
}

function buildExportObject() {
  const mode = document.getElementById('export-mode').value;
  const layout = mode === 'semantic' ? null : computeLayout(state.nodes);
  return {
    nodes: state.nodes.map((n) => {
      const out = { id: n.id, label: n.label, type: n.type, layer: n.layer, parentId: n.parentId, description: n.description };
      if (n.owner) out.owner = n.owner;
      if (n.contact) out.contact = n.contact;
      if (layout) {
        if (n.layer === 'base' && layout.bounds.has(n.id)) out.bounds = layout.bounds.get(n.id);
        else if (layout.positions.has(n.id)) out.position = layout.positions.get(n.id);
      }
      return out;
    }),
    edges: state.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label })),
  };
}

function bindTreeButtons() {
  document.getElementById('tree-search').addEventListener('input', (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderTree();
  });
  document.getElementById('btn-add-root').addEventListener('click', () => {
    const id = generateUniqueId('macro-nuevo');
    state.nodes.push({ id, label: 'Nuevo Sistema', type: 'macro-system', layer: 'base', parentId: null, description: '' });
    state.selectedId = id;
    saveDraft(); renderAll();
  });
  document.getElementById('btn-add-child').addEventListener('click', () => {
    const parent = getNode(state.selectedId);
    const parentId = parent ? parent.id : null;
    const isMacro = parent && parent.type === 'macro-system';
    const layer = isMacro ? 'base' : parent ? 'backend' : 'base';
    const type = isMacro ? 'system' : parent ? 'service' : 'macro-system';
    const id = generateUniqueId(layer === 'base' ? 'sys-nuevo' : 'comp-nuevo');
    state.nodes.push({ id, label: layer === 'base' ? 'Nuevo Subsistema' : 'Nuevo Componente', type, layer, parentId, description: '' });
    if (parentId) state.collapsed.delete(parentId);
    state.selectedId = id;
    saveDraft(); renderAll();
  });
  document.getElementById('btn-move-up').addEventListener('click', () => moveSelectedSibling(-1));
  document.getElementById('btn-move-down').addEventListener('click', () => moveSelectedSibling(1));
  document.getElementById('btn-delete').addEventListener('click', () => {
    const node = getNode(state.selectedId);
    if (!node) return;
    const desc = getDescendantIds(node.id);
    if (!confirm(`¿Eliminar "${node.label}"${desc.size ? ` y sus ${desc.size} hijos` : ''}?`)) return;
    const removed = new Set([node.id, ...desc]);
    state.nodes = state.nodes.filter((n) => !removed.has(n.id));
    state.edges = state.edges.filter((e) => !removed.has(e.source) && !removed.has(e.target));
    state.selectedId = state.nodes[0]?.id || null;
    saveDraft(); renderAll();
  });
}

function moveSelectedSibling(delta) {
  const node = getNode(state.selectedId);
  if (!node) return;
  const idxs = state.nodes.map((n, i) => (n.parentId === node.parentId ? i : -1)).filter((i) => i >= 0);
  const pos = idxs.indexOf(state.nodes.indexOf(node));
  const swap = pos + delta;
  if (pos < 0 || swap < 0 || swap >= idxs.length) return;
  const [a, b] = [idxs[pos], idxs[swap]];
  [state.nodes[a], state.nodes[b]] = [state.nodes[b], state.nodes[a]];
  saveDraft(); renderAll();
}

function validateGraph() {
  const warnings = [];
  const byId = new Map();
  state.nodes.forEach((n) => {
    if (byId.has(n.id)) warnings.push(`ID duplicado: "${n.id}"`);
    byId.set(n.id, n);
  });
  state.nodes.forEach((n) => {
    if (n.parentId && !byId.has(n.parentId)) warnings.push(`"${n.label}" referencia padre inexistente: "${n.parentId}"`);
    const seen = new Set([n.id]);
    let cur = n.parentId;
    while (cur) {
      if (seen.has(cur)) { warnings.push(`Ciclo jerárquico en "${n.id}"`); break; }
      seen.add(cur);
      cur = byId.get(cur)?.parentId || null;
    }
  });
  state.edges.forEach((e) => {
    if (!byId.has(e.source)) warnings.push(`Conexión "${e.id}" origen inexistente: "${e.source}"`);
    if (!byId.has(e.target)) warnings.push(`Conexión "${e.id}" destino inexistente: "${e.target}"`);
  });
  return warnings;
}

function renderValidation() {
  const w = validateGraph();
  const pill = document.getElementById('validation-pill');
  const drawer = document.getElementById('warnings-drawer');
  if (!w.length) {
    pill.textContent = '✓ Válido';
    pill.className = 'status-pill ok';
    drawer.innerHTML = '<strong>Sin errores de estructura ni referencias rotas.</strong>';
    drawer.classList.add('hidden');
  } else {
    pill.textContent = `⚠ ${w.length} aviso${w.length > 1 ? 's' : ''}`;
    pill.className = 'status-pill warn';
    drawer.innerHTML = `<strong>Advertencias (${w.length}):</strong><ul>${w.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>`;
  }
}

const getNode = (id) => state.nodes.find((n) => n.id === id) || null;
const getChildren = (pid) => state.nodes.filter((n) => (n.parentId || null) === pid);

function getDescendantIds(id) {
  const out = new Set();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop();
    state.nodes.forEach((n) => {
      if (n.parentId === cur && !out.has(n.id)) { out.add(n.id); stack.push(n.id); }
    });
  }
  return out;
}

function generateUniqueId(prefix) {
  const existing = new Set(state.nodes.map((n) => n.id));
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id;
  do {
    let tok = '';
    for (let i = 0; i < 6; i++) tok += chars[Math.floor(Math.random() * chars.length)];
    id = `${prefix ? prefix.split('-')[0] : 'n'}-${tok}`;
  } while (existing.has(id));
  return id;
}

function computeLayout(nodes) {
  const LW = 114, LH = 26, GX = 12, GY = 10, COLS = 3;
  const PX = 18, PT = 32, PB = 16, SG = 14, RGX = 28, M = 20;
  const byParent = new Map();
  nodes.forEach((n) => {
    const k = n.parentId || '__ROOT__';
    if (!byParent.has(k)) byParent.set(k, []);
    byParent.get(k).push(n);
  });
  const bounds = new Map(), positions = new Map(), sizes = new Map();

  function measure(node) {
    if (node.layer !== 'base') { const s = { w: LW, h: LH }; sizes.set(node.id, s); return s; }
    const kids = byParent.get(node.id) || [];
    const baseKids = kids.filter((c) => c.layer === 'base');
    const leafKids = kids.filter((c) => c.layer !== 'base');
    let cw = baseKids.length || leafKids.length ? 0 : 220;
    let ch = baseKids.length || leafKids.length ? 0 : 44;
    baseKids.forEach((k, i) => {
      const s = measure(k);
      cw = Math.max(cw, s.w);
      ch += s.h + (i > 0 ? SG : 0);
    });
    const bands = ['frontend', 'backend', 'bbdd'].map((l) => leafKids.filter((k) => k.layer === l)).filter((a) => a.length);
    bands.forEach((b, i) => {
      if (i > 0 || baseKids.length) ch += SG;
      const cols = Math.min(COLS, b.length);
      const rows = Math.ceil(b.length / COLS);
      cw = Math.max(cw, cols * LW + (cols - 1) * GX);
      ch += rows * LH + (rows - 1) * GY;
    });
    const s = { w: Math.max(240, cw + PX * 2), h: Math.max(88, ch + PT + PB) };
    sizes.set(node.id, s);
    return s;
  }

  function place(node, x, y) {
    const s = sizes.get(node.id);
    if (node.layer !== 'base') { positions.set(node.id, { x: x + LW / 2, y: y + LH / 2 }); return; }
    bounds.set(node.id, { x, y, w: s.w, h: s.h });
    const kids = byParent.get(node.id) || [];
    const baseKids = kids.filter((c) => c.layer === 'base');
    const leafKids = kids.filter((c) => c.layer !== 'base');
    let cy = y + PT;
    const iw = s.w - PX * 2;
    baseKids.forEach((k, i) => {
      if (i > 0) cy += SG;
      place(k, x + PX, cy);
      cy += sizes.get(k.id).h;
    });
    const bands = ['frontend', 'backend', 'bbdd'].map((l) => leafKids.filter((k) => k.layer === l)).filter((a) => a.length);
    bands.forEach((b, i) => {
      if (i > 0 || baseKids.length) cy += SG;
      const rows = Math.ceil(b.length / COLS);
      for (let r = 0; r < rows; r++) {
        const items = b.slice(r * COLS, (r + 1) * COLS);
        const rw = items.length * LW + (items.length - 1) * GX;
        let cx = x + PX + (iw - rw) / 2;
        items.forEach((it) => { positions.set(it.id, { x: cx + LW / 2, y: cy + LH / 2 }); cx += LW + GX; });
        cy += LH + (r < rows - 1 ? GY : 0);
      }
    });
  }

  const roots = byParent.get('__ROOT__') || [];
  roots.forEach(measure);
  let cx = M, th = 0;
  roots.forEach((r, i) => {
    if (i > 0) cx += RGX;
    place(r, cx, M);
    cx += sizes.get(r.id).w;
    th = Math.max(th, M + sizes.get(r.id).h + M);
  });
  return { bounds, positions, width: Math.max(600, cx + M), height: Math.max(360, th) };
}

function renderAll() { renderTree(); renderInspector(); renderPreview(); renderValidation(); }

function renderTree() {
  const container = document.getElementById('tree-container');
  container.innerHTML = '';
  document.getElementById('node-count').textContent = `${state.nodes.length} nodos · ${state.edges.length} conex.`;
  const q = state.search;
  const match = new Set();
  if (q) {
    state.nodes.forEach((n) => {
      if (n.label.toLowerCase().includes(q) || n.id.toLowerCase().includes(q) || n.type.toLowerCase().includes(q) || n.layer.toLowerCase().includes(q)) {
        match.add(n.id);
        let p = n.parentId;
        while (p) { match.add(p); p = getNode(p)?.parentId || null; }
      }
    });
  }
  function branch(pid, depth) {
    getChildren(pid).forEach((node) => {
      if (q && !match.has(node.id)) return;
      const hasKids = getChildren(node.id).length > 0;
      const col = !q && state.collapsed.has(node.id);
      const row = document.createElement('div');
      row.className = 'tree-row' + (state.selectedId === node.id ? ' selected' : '');
      row.style.paddingLeft = `${8 + depth * 15}px`;
      const tg = document.createElement('span');
      tg.className = 'tree-toggle';
      tg.textContent = hasKids ? (col ? '▸' : '▾') : '';
      tg.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!hasKids) return;
        col ? state.collapsed.delete(node.id) : state.collapsed.add(node.id);
        renderTree();
      });
      const dot = document.createElement('span'); dot.className = `dot dot-${node.layer}`;
      const lbl = document.createElement('span'); lbl.className = 'tree-label'; lbl.textContent = node.label;
      const typ = document.createElement('span'); typ.className = 'tree-type'; typ.textContent = node.type;
      row.append(tg, dot, lbl, typ);
      row.addEventListener('click', () => { state.selectedId = node.id; renderTree(); renderInspector(); renderPreview(); });
      container.appendChild(row);
      if (hasKids && !col) branch(node.id, depth + 1);
    });
  }
  branch(null, 0);
}

function renderInspector() {
  const body = document.getElementById('inspector-body');
  const badge = document.getElementById('inspector-badge');
  const node = getNode(state.selectedId);
  if (!node) { badge.textContent = ''; body.innerHTML = '<div class="empty-state">Selecciona un nodo.</div>'; return; }
  badge.textContent = node.id;
  const invalid = getDescendantIds(node.id); invalid.add(node.id);
  const parentOpts = [`<option value="" ${!node.parentId ? 'selected' : ''}>(Raíz)</option>`,
    ...state.nodes.filter((n) => !invalid.has(n.id)).map((n) => `<option value="${escapeHtml(n.id)}" ${node.parentId === n.id ? 'selected' : ''}>${escapeHtml(n.label)} [${escapeHtml(n.layer)}]</option>`)].join('');
  const typeOpts = TYPE_OPTIONS.map((t) => `<option value="${t}" ${node.type === t ? 'selected' : ''}>${t}</option>`).join('');
  const layerOpts = LAYER_OPTIONS.map((l) => `<option value="${l}" ${node.layer === l ? 'selected' : ''}>${l}</option>`).join('');
  const relEdges = state.edges.filter((e) => e.source === node.id || e.target === node.id);
  const targetOpts = state.nodes.filter((n) => n.id !== node.id).map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.label)} [${escapeHtml(n.layer)}]</option>`).join('');

  body.innerHTML = `
    <div class="field"><label for="f-label">Nombre visible</label><input id="f-label" type="text" value="${escapeHtml(node.label)}" /></div>
    <details style="margin-bottom:10px;font-size:11px;color:var(--muted);"><summary style="cursor:pointer;">Avanzado (ID interno: ${escapeHtml(node.id)})</summary><div class="field" style="margin-top:6px;"><label for="f-id">ID inmutable (al cambiarlo actualiza referencias)</label><input id="f-id" type="text" value="${escapeHtml(node.id)}" /></div></details>
    <div class="field-row">
      <div class="field"><label for="f-layer">Capa</label><select id="f-layer">${layerOpts}</select></div>
      <div class="field"><label for="f-type">Tipo</label><select id="f-type">${typeOpts}</select></div>
    </div>
    <div class="field"><label for="f-parent">Nodo padre (SceneTree)</label><select id="f-parent">${parentOpts}</select></div>
    <div class="field-row"><div class="field"><label for="f-owner">Responsable (owner)</label><input id="f-owner" type="text" value="${escapeHtml(node.owner || '')}" placeholder="Ej. Equipo ERP · @ana" /></div><div class="field"><label for="f-contact">Canal / contacto</label><input id="f-contact" type="text" value="${escapeHtml(node.contact || '')}" placeholder="Ej. #erp-soporte" /></div></div>
    <div class="field"><label for="f-desc">Descripción</label><textarea id="f-desc">${escapeHtml(node.description || '')}</textarea></div>
    <div class="section-divider">Conexiones (${relEdges.length})</div>
    <div id="edge-list"></div>
    <div class="add-edge-box">
      <div style="font-size:11px;color:var(--muted);">Agregar conexión saliente (→)</div>
      <select id="new-edge-target" class="compact-select">${targetOpts}</select>
      <input id="new-edge-label" type="text" placeholder="Etiqueta (ej. REST / SQL / CDC)" style="padding:5px 7px;font-size:11px;border-radius:5px;border:1px solid var(--border);background:var(--panel-alt);color:var(--text);" />
      <button id="btn-add-edge" class="btn btn-primary">+ Agregar conexión</button>
    </div>`;

  document.getElementById('f-label').addEventListener('input', (e) => { node.label = e.target.value; saveDraft(); renderTree(); renderPreview(); });
  document.getElementById('f-id').addEventListener('change', (e) => {
    const nextId = e.target.value.trim();
    if (!nextId || nextId === node.id) { e.target.value = node.id; return; }
    if (state.nodes.some((n) => n.id === nextId)) { alert(`Ya existe "${nextId}".`); e.target.value = node.id; return; }
    const oldId = node.id; node.id = nextId;
    state.nodes.forEach((n) => { if (n.parentId === oldId) n.parentId = nextId; });
    state.edges.forEach((ed) => { if (ed.source === oldId) ed.source = nextId; if (ed.target === oldId) ed.target = nextId; });
    state.selectedId = nextId; saveDraft(); renderAll(); toast(`ID: ${oldId} → ${nextId}`);
  });
  document.getElementById('f-layer').addEventListener('change', (e) => { node.layer = e.target.value; saveDraft(); renderAll(); });
  document.getElementById('f-type').addEventListener('change', (e) => { node.type = e.target.value; saveDraft(); renderAll(); });
  document.getElementById('f-parent').addEventListener('change', (e) => { node.parentId = e.target.value || null; if (node.parentId) state.collapsed.delete(node.parentId); saveDraft(); renderAll(); });
  document.getElementById('f-desc').addEventListener('input', (e) => { node.description = e.target.value; saveDraft(); renderPreview(); });
  document.getElementById('f-owner').addEventListener('input', (e) => { node.owner = e.target.value; saveDraft(); renderPreview(); });
  document.getElementById('f-contact').addEventListener('input', (e) => { node.contact = e.target.value; saveDraft(); renderPreview(); });

  const edgeList = document.getElementById('edge-list');
  if (!relEdges.length) edgeList.innerHTML = '<div style="font-size:11px;color:var(--muted);margin-bottom:6px;">Sin conexiones directas.</div>';
  relEdges.forEach((edge) => {
    const isOut = edge.source === node.id;
    const otherId = isOut ? edge.target : edge.source;
    const other = getNode(otherId);
    const item = document.createElement('div');
    item.className = 'edge-item';
    item.innerHTML = `<div class="edge-item-top"><button class="edge-jump">${isOut ? '→' : '←'} ${escapeHtml(other ? other.label : otherId)}</button><button class="btn btn-danger" style="padding:2px 6px;font-size:10px;">✕</button></div><input type="text" value="${escapeHtml(edge.label || '')}" placeholder="Etiqueta..." />`;
    item.querySelector('.edge-jump').addEventListener('click', () => { if (other) { state.selectedId = other.id; renderAll(); } });
    item.querySelector('.btn-danger').addEventListener('click', () => { state.edges = state.edges.filter((x) => x.id !== edge.id); saveDraft(); renderAll(); });
    item.querySelector('input').addEventListener('input', (e) => { edge.label = e.target.value; saveDraft(); renderPreview(); });
    edgeList.appendChild(item);
  });
  document.getElementById('btn-add-edge').addEventListener('click', () => {
    const target = document.getElementById('new-edge-target').value;
    if (!target) return;
    const label = document.getElementById('new-edge-label').value.trim() || 'flujo';
    const existing = new Set(state.edges.map((x) => x.id));
    let n = state.edges.length + 1;
    while (existing.has(`tx-${n}`)) n++;
    state.edges.push({ id: `tx-${n}`, source: node.id, target, label });
    saveDraft(); renderAll();
  });
}

function bindPreviewControls() {
  document.querySelectorAll('.focus-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pvFocus = btn.dataset.pvFocus;
      document.querySelectorAll('.focus-chip').forEach((b) => b.classList.toggle('active', b === btn));
      renderPreview();
    });
  });
  document.getElementById('pv-tx').addEventListener('change', (e) => { state.pvShowTx = e.target.checked; renderPreview(); });
  document.getElementById('pv-owners').addEventListener('change', (e) => { state.pvShowOwners = e.target.checked; renderPreview(); });
}

function svgEl(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
  if (parent) parent.appendChild(n);
  return n;
}

function renderPreview() {
  const svg = document.getElementById('preview-svg');
  const root = document.getElementById('pv-root');
  root.innerHTML = '';
  const layout = computeLayout(state.nodes);
  svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
  const gBase = svgEl('g', {}, root), gTx = svgEl('g', {}, root), gNodes = svgEl('g', {}, root);

  state.nodes.filter((n) => n.layer === 'base' && layout.bounds.has(n.id)).forEach((n) => {
    const b = layout.bounds.get(n.id);
    const g = svgEl('g', { class: `pv-territory ${n.type === 'macro-system' ? 'macro' : n.type}` + (state.selectedId === n.id ? ' selected' : '') }, gBase);
    svgEl('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 10 }, g);
    svgEl('text', { x: b.x + 12, y: b.y + 20 }, g).textContent = n.label;
    if (state.pvShowOwners && (n.owner || n.description)) {
      const tag = svgEl('g', { class: 'pv-owner-tag' }, g);
      const ownerLine = [n.owner, n.contact].filter(Boolean).join(' · ') || 'Sin responsable';
      const shortDesc = n.description ? (n.description.length > 44 ? n.description.slice(0, 43) + '…' : n.description) : '';
      const tw = Math.min(b.w - 20, Math.max(120, Math.max(ownerLine.length, shortDesc.length) * 4.6 + 14));
      const tx = b.x + b.w - tw - 8;
      svgEl('rect', { x: tx, y: b.y + 5, width: tw, height: shortDesc ? 24 : 14 }, tag);
      svgEl('text', { class: 'owner-name', x: tx + 6, y: b.y + 15 }, tag).textContent = ownerLine;
      if (shortDesc) svgEl('text', { class: 'owner-desc', x: tx + 6, y: b.y + 25 }, tag).textContent = shortDesc;
    }
    g.addEventListener('click', () => { state.selectedId = n.id; renderTree(); renderInspector(); renderPreview(); });
  });

  if (state.pvShowTx) {
    state.edges.forEach((e) => {
      const p1 = layout.positions.get(e.source), p2 = layout.positions.get(e.target);
      if (!p1 || !p2) return;
      const src = getNode(e.source), tgt = getNode(e.target);
      const focus = state.pvFocus === 'all' || src?.layer === state.pvFocus || tgt?.layer === state.pvFocus || src?.id === state.selectedId || tgt?.id === state.selectedId;
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x, dy = p2.y - p1.y, d = Math.hypot(dx, dy) || 1;
      const off = Math.min(24, d * 0.1);
      const cx = mx - (dy / d) * off, cy = my + (dx / d) * off;
      const g = svgEl('g', { class: 'pv-edge' + (focus ? '' : ' dimmed') }, gTx);
      svgEl('path', { d: `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`, 'marker-end': 'url(#pv-arrow)' }, g);
    });
  }

  state.nodes.filter((n) => n.layer !== 'base' && layout.positions.has(n.id)).forEach((n) => {
    const p = layout.positions.get(n.id);
    const focus = state.pvFocus === 'all' || n.layer === state.pvFocus || n.id === state.selectedId;
    const g = svgEl('g', { class: `pv-node ${n.layer}` + (focus ? '' : ' dimmed') + (state.selectedId === n.id ? ' selected' : ''), transform: `translate(${p.x}, ${p.y})` }, gNodes);
    svgEl('rect', { x: -57, y: -13, width: 114, height: 26, rx: n.layer === 'bbdd' ? 2 : 6 }, g);
    svgEl('text', { x: 0, y: 3.5, 'text-anchor': 'middle' }, g).textContent = n.label.length > 18 ? n.label.slice(0, 17) + '…' : n.label;
    g.addEventListener('click', () => { state.selectedId = n.id; renderTree(); renderInspector(); renderPreview(); });
  });
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

init().catch((err) => { console.error(err); alert('Error: ' + err.message); });