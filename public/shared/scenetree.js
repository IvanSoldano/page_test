/*
 * Shared SceneTree component (window.SceneTree)
 * Reutilizado por public/poc-cards/ y public/poc-editor/.
 * Incluye búsqueda insensible a tildes/caracteres especiales y auto-expansión.
 */
(function () {
  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function renderSceneTree(container, nodes, opts = {}) {
    const {
      selectedId = null,
      collapsed = new Set(),
      search = '',
      onSelect = () => {},
      onToggleCollapse = () => {},
    } = opts;

    container.innerHTML = '';

    const byId = new Map(nodes.map((n) => [n.id, n]));
    const byParent = new Map();
    nodes.forEach((n) => {
      const k = n.parentId && byId.has(n.parentId) ? n.parentId : '__ROOT__';
      if (!byParent.has(k)) byParent.set(k, []);
      byParent.get(k).push(n);
    });

    const getKids = (pid) => byParent.get(pid || '__ROOT__') || [];
    const normQuery = normalizeText(search);
    const matchingIds = new Set();

    if (normQuery) {
      nodes.forEach((n) => {
        const hay = normalizeText(
          [n.label, n.id, n.type, n.layer, n.owner, n.contact, n.description].filter(Boolean).join(' ')
        );
        if (hay.includes(normQuery)) {
          matchingIds.add(n.id);
          let cur = n.parentId;
          while (cur && byId.has(cur)) {
            matchingIds.add(cur);
            cur = byId.get(cur).parentId;
          }
        }
      });

      if (matchingIds.size === 0) {
        const empty = document.createElement('div');
        empty.className = 'st-empty';
        empty.textContent = 'Sin resultados.';
        container.appendChild(empty);
        return;
      }
    }

    function renderBranch(parentId, depth) {
      getKids(parentId).forEach((node) => {
        if (normQuery && !matchingIds.has(node.id)) return;
        const kids = getKids(node.id);
        const hasKids = kids.length > 0;
        // Al buscar, expandir automáticamente las ramas que contienen resultados
        const isCollapsed = !normQuery && collapsed.has(node.id);

        const row = document.createElement('div');
        row.className = 'st-row' + (selectedId === node.id ? ' selected' : '');
        row.style.paddingLeft = `${8 + depth * 15}px`;

        const toggle = document.createElement('span');
        toggle.className = 'st-toggle';
        toggle.textContent = hasKids ? (isCollapsed ? '▸' : '▾') : '';
        toggle.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!hasKids) return;
          onToggleCollapse(node.id);
        });

        const dot = document.createElement('span');
        dot.className = `st-dot st-dot-${node.layer}`;

        const label = document.createElement('span');
        label.className = 'st-label';
        label.textContent = node.label;

        const type = document.createElement('span');
        type.className = 'st-type';
        type.textContent = node.type;

        row.append(toggle, dot, label, type);
        row.addEventListener('click', () => onSelect(node.id));
        container.appendChild(row);

        if (hasKids && !isCollapsed) {
          renderBranch(node.id, depth + 1);
        }
      });
    }

    renderBranch(null, 0);
  }

  window.SceneTree = { normalizeText, renderSceneTree };
})();