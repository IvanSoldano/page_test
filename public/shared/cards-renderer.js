/*
 * Shared Card Map Renderer (window.CardsRenderer)
 * Reutilizado por public/poc-cards/ y public/poc-editor/.
 * Sin dependencias ni paso de build.
 */
(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LAYERS = ['frontend', 'backend', 'bbdd'];

  // Estima la altura mínima necesaria para que la Carátula (owner + contact + description + pills)
  // entre completa sin barra de scroll.
  function estimateFrontHeight(node, cardWidth) {
    if (!node || node.type === 'macro-system') return 0;
    const innerW = Math.max(160, cardWidth - 28);
    const charsPerLine = Math.max(20, Math.floor(innerW / 6.3));
    const descText = node.description || 'Sin descripción.';
    const descLines = Math.max(1, Math.ceil(descText.length / charsPerLine));
    const headerH = 36;
    const ownerH = node.contact ? 56 : 42;
    const descH = descLines * 17.5;
    const pillsH = 26;
    const paddingAndGaps = 42;
    return Math.ceil(headerH + ownerH + descH + pillsH + paddingAndGaps);
  }

  function computeLayout(nodes, opts = {}) {
    const useExistingBounds = Boolean(opts.useExistingBounds);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    if (useExistingBounds) {
      const baseNodes = nodes.filter((n) => n.layer === 'base');
      const allHaveBounds = baseNodes.length > 0 && baseNodes.every((n) => n.bounds);
      if (allHaveBounds) {
        const bounds = new Map();
        const positions = new Map();
        let maxX = 0;
        let maxY = 0;
        nodes.forEach((n) => {
          if (n.layer === 'base' && n.bounds) {
            const minFrontH = estimateFrontHeight(n, n.bounds.w);
            const b = { ...n.bounds, h: Math.max(n.bounds.h, minFrontH) };
            bounds.set(n.id, b);
            maxX = Math.max(maxX, b.x + b.w);
            maxY = Math.max(maxY, b.y + b.h);
          } else if (n.position) {
            positions.set(n.id, { ...n.position });
            maxX = Math.max(maxX, n.position.x + 70);
            maxY = Math.max(maxY, n.position.y + 30);
          }
        });
        return { bounds, positions, width: maxX + 30, height: maxY + 30, byId };
      }
    }

    const LW = 114, LH = 28, GX = 12, GY = 10, COLS = 3;
    const PX = 18, PT = 38, PB = 16, SG = 14, RGX = 28, M = 20;
    const byParent = new Map();
    nodes.forEach((n) => {
      const k = n.parentId && byId.has(n.parentId) ? n.parentId : '__ROOT__';
      if (!byParent.has(k)) byParent.set(k, []);
      byParent.get(k).push(n);
    });

    const bounds = new Map();
    const positions = new Map();
    const sizes = new Map();

    function measure(node) {
      if (node.layer !== 'base') {
        const sz = { w: LW, h: LH };
        sizes.set(node.id, sz);
        return sz;
      }
      const kids = byParent.get(node.id) || [];
      const baseKids = kids.filter((c) => c.layer === 'base');
      const leafKids = kids.filter((c) => c.layer !== 'base');
      let cw = baseKids.length || leafKids.length ? 0 : 250;
      let ch = baseKids.length || leafKids.length ? 0 : 90;

      baseKids.forEach((k, i) => {
        const s = measure(k);
        cw = Math.max(cw, s.w);
        ch += s.h + (i > 0 ? SG : 0);
      });

      const bands = LAYERS.map((l) => leafKids.filter((k) => k.layer === l)).filter((a) => a.length);
      bands.forEach((b, i) => {
        if (i > 0 || baseKids.length) ch += SG;
        const cols = Math.min(COLS, b.length);
        const rows = Math.ceil(b.length / COLS);
        cw = Math.max(cw, cols * LW + (cols - 1) * GX);
        ch += rows * LH + (rows - 1) * GY;
      });

      const minW = node.type === 'macro-system' ? 280 : 260;
      const minH = node.type === 'subsystem' ? 110 : 150;
      const w = Math.max(minW, cw + PX * 2);
      const interiorH = Math.max(minH, ch + PT + PB);
      const frontH = estimateFrontHeight(node, w);
      const sz = { w, h: Math.max(interiorH, frontH) };
      sizes.set(node.id, sz);
      return sz;
    }

    function place(node, x, y) {
      const s = sizes.get(node.id);
      if (node.layer !== 'base') {
        positions.set(node.id, { x: x + LW / 2, y: y + LH / 2 });
        return;
      }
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

      const bands = LAYERS.map((l) => leafKids.filter((k) => k.layer === l)).filter((a) => a.length);
      bands.forEach((b, i) => {
        if (i > 0 || baseKids.length) cy += SG;
        const rows = Math.ceil(b.length / COLS);
        for (let r = 0; r < rows; r++) {
          const items = b.slice(r * COLS, (r + 1) * COLS);
          const rw = items.length * LW + (items.length - 1) * GX;
          let cx = x + PX + (iw - rw) / 2;
          items.forEach((it) => {
            positions.set(it.id, { x: cx + LW / 2, y: cy + LH / 2 });
            cx += LW + GX;
          });
          cy += LH + (r < rows - 1 ? GY : 0);
        }
      });
    }

    const roots = byParent.get('__ROOT__') || [];
    roots.forEach(measure);
    let cx = M;
    let totalH = 0;
    roots.forEach((r, i) => {
      if (i > 0) cx += RGX;
      place(r, cx, M);
      cx += sizes.get(r.id).w;
      totalH = Math.max(totalH, M + sizes.get(r.id).h + M);
    });

    return {
      bounds,
      positions,
      width: Math.max(620, cx + M),
      height: Math.max(380, totalH),
      byId,
    };
  }

  function svgEl(tag, attrs, parent) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    if (parent) parent.appendChild(el);
    return el;
  }

  function countDescendants(nodes, rootId) {
    const byParent = new Map();
    nodes.forEach((n) => {
      if (!n.parentId) return;
      if (!byParent.has(n.parentId)) byParent.set(n.parentId, []);
      byParent.get(n.parentId).push(n);
    });
    const counts = { frontend: 0, backend: 0, bbdd: 0 };
    const stack = [...(byParent.get(rootId) || [])];
    while (stack.length) {
      const cur = stack.pop();
      if (counts[cur.layer] !== undefined) counts[cur.layer]++;
      (byParent.get(cur.id) || []).forEach((k) => stack.push(k));
    }
    return counts;
  }

  function renderCardMap(worldEl, data, opts = {}) {
    const {
      useExistingBounds = false,
      flippedCards = new Set(),
      selectedId = null,
      focusLayer = null,
      visibleLayers = { frontend: true, backend: true, bbdd: true },
      showTx = true,
      onSelectNode = () => {},
      onDoubleClickNode = null,
      onToggleCard = () => {},
      onHoverNode = null,
    } = opts;

    const nodes = data.nodes || [];
    const edges = data.edges || [];
    const layout = computeLayout(nodes, { useExistingBounds });
    const byId = layout.byId;

    worldEl.innerHTML = '';
    worldEl.style.width = `${layout.width}px`;
    worldEl.style.height = `${layout.height}px`;

    const isLayerVisible = (layer) =>
      layer === 'base' || Boolean(visibleLayers[layer] || focusLayer === layer);

    function getCoveringCardId(nodeId) {
      let cur = byId.get(nodeId);
      let covering = null;
      while (cur && cur.parentId) {
        const parent = byId.get(cur.parentId);
        if (!parent) break;
        if (parent.type !== 'macro-system' && flippedCards.has(parent.id)) {
          covering = parent.id;
        }
        cur = parent;
      }
      return covering;
    }

    function getAnchorPoint(nodeId) {
      const covering = getCoveringCardId(nodeId);
      const targetId = covering || nodeId;
      const b = layout.bounds.get(targetId);
      if (b) return { x: b.x + b.w / 2, y: b.y + b.h / 2, id: targetId };
      const p = layout.positions.get(targetId);
      if (p) return { x: p.x, y: p.y, id: targetId };
      return null;
    }

    nodes
      .filter((n) => n.layer === 'base' && n.type === 'macro-system' && layout.bounds.has(n.id))
      .forEach((n) => {
        const b = layout.bounds.get(n.id);
        const div = document.createElement('div');
        div.className = 'cm-macro' + (selectedId === n.id ? ' selected' : '');
        div.style.left = `${b.x}px`;
        div.style.top = `${b.y}px`;
        div.style.width = `${b.w}px`;
        div.style.height = `${b.h}px`;

        const hdr = document.createElement('div');
        hdr.className = 'cm-macro-header';
        hdr.innerHTML = `<span class="cm-macro-title"></span><span class="cm-macro-owner"></span>`;
        hdr.querySelector('.cm-macro-title').textContent = n.label;
        hdr.querySelector('.cm-macro-owner').textContent = [n.owner, n.contact].filter(Boolean).join(' · ');
        hdr.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectNode(n.id);
        });
        if (onDoubleClickNode) {
          hdr.addEventListener('dblclick', (e) => { e.stopPropagation(); onDoubleClickNode(n.id); });
        }

        div.appendChild(hdr);
        worldEl.appendChild(div);
      });

    nodes
      .filter((n) => n.layer === 'base' && n.type !== 'macro-system' && layout.bounds.has(n.id))
      .forEach((n) => {
        if (getCoveringCardId(n.id)) return;

        const b = layout.bounds.get(n.id);
        const isFront = flippedCards.has(n.id);
        const card = document.createElement('div');
        card.className =
          `cm-card ${n.type}` +
          (isFront ? ' is-front' : ' is-back') +
          (selectedId === n.id ? ' selected' : '');
        card.style.left = `${b.x}px`;
        card.style.top = `${b.y}px`;
        card.style.width = `${b.w}px`;
        card.style.height = `${b.h}px`;

        const hdr = document.createElement('div');
        hdr.className = 'cm-card-header';
        const title = document.createElement('span');
        title.className = 'cm-card-title';
        title.textContent = n.label;

        const flipBtn = document.createElement('button');
        flipBtn.type = 'button';
        flipBtn.className = 'cm-flip-btn';
        flipBtn.textContent = isFront ? '↻ Interior' : '↻ Carátula';
        flipBtn.title = isFront
          ? 'Ver contenido técnico interior'
          : 'Voltear a carátula (Responsable y descripción)';
        flipBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          onToggleCard(n.id);
        });

        hdr.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectNode(n.id);
        });
        if (onDoubleClickNode) { hdr.addEventListener('dblclick', (e) => { e.stopPropagation(); onDoubleClickNode(n.id); }); }
        hdr.append(title, flipBtn);
        card.appendChild(hdr);

        if (isFront) {
          const body = document.createElement('div');
          body.className = 'cm-front-body';
          const counts = countDescendants(nodes, n.id);

          const ownerBox = document.createElement('div');
          ownerBox.className = 'cm-owner-box';
          ownerBox.innerHTML = `<span class="cm-owner-label">Responsable</span><span class="cm-owner-value"></span><span class="cm-owner-contact"></span>`;
          ownerBox.querySelector('.cm-owner-value').textContent = n.owner || 'Sin responsable asignado';
          ownerBox.querySelector('.cm-owner-contact').textContent = n.contact || '';
          if (!n.contact) ownerBox.querySelector('.cm-owner-contact').remove();

          const desc = document.createElement('p');
          desc.className = 'cm-desc';
          desc.textContent = n.description || 'Sin descripción.';

          const pills = document.createElement('div');
          pills.className = 'cm-counts';
          if (counts.frontend) pills.innerHTML += `<span class="cm-count-pill fe">FE: ${counts.frontend}</span>`;
          if (counts.backend) pills.innerHTML += `<span class="cm-count-pill be">BE: ${counts.backend}</span>`;
          if (counts.bbdd) pills.innerHTML += `<span class="cm-count-pill db">BBDD: ${counts.bbdd}</span>`;

          body.append(ownerBox, desc, pills);
          body.addEventListener('click', (e) => {
            e.stopPropagation();
            onSelectNode(n.id);
          });
          if (onDoubleClickNode) { body.addEventListener('dblclick', (e) => { e.stopPropagation(); onDoubleClickNode(n.id); }); }
          card.appendChild(body);
        }

        worldEl.appendChild(card);
      });

    nodes
      .filter((n) => n.layer !== 'base' && layout.positions.has(n.id))
      .forEach((n) => {
        if (!isLayerVisible(n.layer)) return;
        if (getCoveringCardId(n.id)) return;

        const p = layout.positions.get(n.id);
        const focused = !focusLayer || n.layer === focusLayer || n.id === selectedId;
        const el = document.createElement('div');
        el.className =
          `cm-node ${n.type === 'etl_job' ? 'etl_job' : n.layer}` +
          (focused ? '' : ' dimmed') +
          (selectedId === n.id ? ' selected' : '');
        el.style.left = `${p.x}px`;
        el.style.top = `${p.y}px`;
        el.textContent = n.label;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectNode(n.id);
        });
        if (onDoubleClickNode) { el.addEventListener('dblclick', (e) => { e.stopPropagation(); onDoubleClickNode(n.id); }); }
        if (onHoverNode) {
          el.addEventListener('mousemove', (e) => onHoverNode(n, e));
          el.addEventListener('mouseleave', () => onHoverNode(null, null));
        }
        worldEl.appendChild(el);
      });

    if (showTx) {
      const svg = svgEl('svg', { class: 'cm-edges-svg', viewBox: `0 0 ${layout.width} ${layout.height}` }, worldEl);
      const defs = svgEl('defs', {}, svg);
      const marker = svgEl(
        'marker',
        { id: 'cm-arrow-tx', viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' },
        defs
      );
      svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#f59e0b' }, marker);

      const seenPairs = new Set();
      edges.forEach((e) => {
        const srcNode = byId.get(e.source);
        const tgtNode = byId.get(e.target);
        if (!srcNode || !tgtNode) return;

        const srcCovered = Boolean(getCoveringCardId(e.source));
        const tgtCovered = Boolean(getCoveringCardId(e.target));
        if (!srcCovered && !isLayerVisible(srcNode.layer)) return;
        if (!tgtCovered && !isLayerVisible(tgtNode.layer)) return;

        const a1 = getAnchorPoint(e.source);
        const a2 = getAnchorPoint(e.target);
        if (!a1 || !a2 || a1.id === a2.id) return;

        const pairKey = `${a1.id}->${a2.id}`;
        if (seenPairs.has(pairKey)) return;
        seenPairs.add(pairKey);

        const touchesFocus =
          !focusLayer ||
          srcCovered ||
          tgtCovered ||
          srcNode.layer === focusLayer ||
          tgtNode.layer === focusLayer ||
          e.source === selectedId ||
          e.target === selectedId;

        const mx = (a1.x + a2.x) / 2;
        const my = (a1.y + a2.y) / 2;
        const dx = a2.x - a1.x;
        const dy = a2.y - a1.y;
        const dist = Math.hypot(dx, dy) || 1;
        const off = Math.min(26, dist * 0.1);
        const cx = mx - (dy / dist) * off;
        const cy = my + (dx / dist) * off;

        const g = svgEl('g', { class: 'cm-edge' + (touchesFocus ? '' : ' dimmed') }, svg);
        svgEl('path', { d: `M ${a1.x} ${a1.y} Q ${cx} ${cy} ${a2.x} ${a2.y}`, 'marker-end': 'url(#cm-arrow-tx)' }, g);
      });
    }

    return layout;
  }

  window.CardsRenderer = { computeLayout, renderCardMap };
})();