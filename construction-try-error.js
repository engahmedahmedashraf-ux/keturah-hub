(() => {
  const GROUPS = [
    { id: 'ALL', label: 'All assets', note: 'Complete PDF WBS' },
    { id: 'MANSIONS', label: 'Mansions', note: '12 separate villas · 02–13' },
    { id: 'PLOT16', label: 'Plot 16', note: 'Buildings B01 and B02 · shared scope separate' },
    { id: 'PLOT14', label: 'Plot 14', note: 'Six buildings · plot-wide and shared scopes separate' },
  ];
  const WORK_PACKAGES = [
    { id: 'concrete-structure-works', label: 'Concrete Structure Works' },
    { id: 'internal-finishing', label: 'Internal Finishing' },
    { id: 'mep-works', label: 'MEP Works' },
    { id: 'external-works', label: 'External Works' },
    { id: 'external-facade-finishing', label: 'External Facade & finishing' },
    { id: 'lift-works', label: 'Lift Works' },
  ];
  const WBS_FLOORS = [
    { id: 'basement-02', label: 'Basement 02', matches: /^(?:basement 0?2(?: floor)?|b0?2)$/ },
    { id: 'basement-01', label: 'Basement 01', matches: /^(?:basement 0?1(?: floor)?|b0?1)$/ },
    { id: 'ground', label: 'Ground floor', matches: /^(?:ground floor|ground floor level 00)$/ },
    { id: 'level-01', label: 'Level 01 · First floor', matches: /^(?:first floor(?: level 0?1| level one)?|level 0?1|level one)$/ },
    { id: 'level-02', label: 'Level 02 · Second floor', matches: /^(?:second floor(?: level 0?2| level two)?|level 0?2|level two)$/ },
    { id: 'level-03', label: 'Level 03 · Third floor', matches: /^(?:third floor(?: level 0?3)?|level 0?3|level three)$/ },
    { id: 'level-04', label: 'Level 04 · Fourth floor', matches: /^(?:fourth floor(?: level 0?4)?|level 0?4|level four)$/ },
    { id: 'level-05', label: 'Level 05 · Fifth floor', matches: /^(?:fifth floor(?: level 0?5)?|level 0?5|level five)$/ },
    { id: 'level-06', label: 'Level 06 · Sixth floor', matches: /^(?:sixth floor(?: level 0?6)?|level 0?6|level six)$/ },
    { id: 'level-07', label: 'Level 07 · Seventh floor', matches: /^(?:seventh floor(?: level 0?7)?|level 0?7|level seven)$/ },
    { id: 'roof', label: 'Roof / terrace', matches: /^(?:roof(?: top roof)?(?: floor)?|penthouse roof|penthouse and roof)$/ },
    { id: 'general', label: 'General / floor not stated' },
  ];

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

  const numberFormat = new Intl.NumberFormat('en-AE', { maximumFractionDigits: 0 });
  const formatNumber = (value) => value == null ? '—' : numberFormat.format(value);
  const formatAED = (value) => value == null ? '—' : `AED ${formatNumber(value)}`;
  const formatDate = (value) => {
    if (!value) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));
  };
  const formatShortDate = (value) => {
    if (!value) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));
  };
  const dayValue = (value) => Date.parse(`${value}T00:00:00Z`);

  function createDashboard(root, data, options = {}) {
    const initialGroup = options.mansionOnly ? 'MANSIONS' : 'ALL';
    const state = { group: initialGroup, asset: 'ALL', query: '', workPackage: 'ALL', floor: 'ALL', collapsed: new Set(), treeInitialized: false };
    const hierarchyLevels = [
      new Set(['concrete structure works', 'internal finishing', 'internal finishing mep', 'external works', 'external facade finishing', 'mep works', 'excavation', 'building g01', 'building c02', 'building g02', 'building f']),
      new Set(['substructure', 'substructure works', 'superstructure', 'superstructure works', 'raft stage', 'ground slab stage', 'external finishes', 'swimming pool', 'landscape works', 'signage works', 'exterior lounge', 'lift works', 'aluminium glazing works', 'aluminuim glazing works', 'facade lighting works', 'mep shaft risers', 'pre testing commissioning works', 'linen chute works', 'staircase 1 2', 'installation', 'civil mep finishes']),
      new Set(['basement 01', 'basement 1', 'basement 02 floor', 'basement 01 floor', 'basement 1 floor', 'basement 1 slab', 'penthouse roof']),
      new Set(['internal finishes', 'foh', 'boh', 'general works', 'parking area', 'lift lobby corridor area', 'service rooms', 'water tanks pump room', 'podium area', 'common area plot 16', 'roads inside the plot', 'wet area bathrooms kitchens', 'dry area flats rooms reception internal corridor']),
    ];
    const normalizeWbsLabel = (value) => String(value ?? '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const nestedZoneLabels = new Set(['foh', 'boh', 'general works', 'parking area', 'lift lobby corridor area', 'service rooms', 'water tanks pump room']);

    function hierarchyLevel(row, parentLevel) {
      const label = normalizeWbsLabel(row.name);
      if (['raft stage', 'ground slab stage'].includes(label)) return 3;
      const knownLevel = hierarchyLevels.findIndex((labels) => labels.has(label));
      if (knownLevel >= 0) {
        const level = knownLevel + 1;
        return level === 4 && parentLevel >= 4 && nestedZoneLabels.has(label) ? 5 : level;
      }
      if (/^(?:ground floor|first floor|second floor|third floor|fourth floor|fifth floor|sixth floor|seventh floor|level \d+|roof(?: floor)?|front elevation|rear elevation|north east elevation|south west elevation|left side elevation|right side elevation)\b/.test(label)) return 3;
      if (/^(?:\(mep\)|dry area|wet area|service rooms area|corridor|balcony area|roof terrace|roof canopy|roof finishes)\b/.test(label)) return 4;
      return null;
    }

    function addHierarchyLevels(rows) {
      let currentScope = '';
      let currentParentLevel = 1;
      let hasScopeHeader = false;
      let isFirstScopeRow = true;
      return rows.map((row) => {
        const scope = `${row.assetId || row.asset}:${row.unitId || row.unit || ''}`;
        if (scope !== currentScope) {
          currentScope = scope;
          isFirstScopeRow = true;
          hasScopeHeader = row.group !== 'MANSIONS' && row.unit && normalizeWbsLabel(row.name) === normalizeWbsLabel(row.unit);
          currentParentLevel = 1;
        }
        const isScopeHeader = isFirstScopeRow && hasScopeHeader && normalizeWbsLabel(row.name) === normalizeWbsLabel(row.unit);
        isFirstScopeRow = false;
        if (isScopeHeader) return { ...row, wbsLevel: 0 };
        const explicitLevel = hierarchyLevel(row, currentParentLevel);
        const isActivity = explicitLevel === null;
        const level = explicitLevel ?? Math.min(Math.max(currentParentLevel + 1, 4), 5);
        if (explicitLevel !== null) currentParentLevel = level;
        return { ...row, wbsLevel: level, isActivity };
      });
    }

    function hierarchyDateWindow(row) {
      if (!row.baselineStart || !row.baselineFinish) return null;
      const start = dayValue(row.baselineStart);
      const finish = dayValue(row.baselineFinish);
      return Number.isFinite(start) && Number.isFinite(finish) ? { start, finish, span: Math.max(0, finish - start) } : null;
    }

    function bestDateContainer(candidates, row) {
      const target = hierarchyDateWindow(row);
      if (!target || !candidates.length) return candidates[0] || null;
      const ranked = candidates.map((node) => {
        const window = hierarchyDateWindow(node.row);
        if (!window) return { node, distance: Number.POSITIVE_INFINITY, overlap: 0, span: Number.POSITIVE_INFINITY };
        const distance = Math.max(0, window.start - target.finish, target.start - window.finish);
        const overlap = Math.max(0, Math.min(window.finish, target.finish) - Math.max(window.start, target.start));
        return { node, distance, overlap, span: window.span };
      });
      const containing = ranked.filter(({ node }) => {
        const window = hierarchyDateWindow(node.row);
        return window && window.start <= target.start && window.finish >= target.finish;
      });
      const pool = containing.length ? containing : ranked;
      pool.sort((left, right) => left.distance - right.distance || right.overlap - left.overlap || left.span - right.span || left.node.sourceOrder - right.node.sourceOrder);
      return pool[0]?.node || null;
    }

    function moveHierarchyNode(node, parent) {
      if (!parent || !node.parent || node.parent === parent) return;
      for (let ancestor = parent; ancestor; ancestor = ancestor.parent) {
        if (ancestor === node) return;
      }
      node.parent.children = node.parent.children.filter((child) => child !== node);
      node.parent = parent;
      parent.children.push(node);
    }

    function normalizeScopeHierarchy(scope) {
      const nodes = [];
      const collect = (node) => {
        node.children.forEach((child) => {
          nodes.push(child);
          collect(child);
        });
      };
      collect(scope);

      const packageNodes = nodes.filter((node) => node.level === 1 && !node.row.isScope);
      const packageFor = (node) => {
        for (let ancestor = node.parent; ancestor && ancestor !== scope; ancestor = ancestor.parent) {
          if (ancestor.level === 1 && !ancestor.row.isScope) return ancestor;
        }
        return null;
      };
      const packageForDates = (node) => bestDateContainer(packageNodes, node.row) || packageFor(node);
      const phaseNames = new Set(['substructure', 'substructure works', 'superstructure', 'superstructure works']);
      const phaseNodes = nodes.filter((node) => phaseNames.has(normalizeWbsLabel(node.row.name)));
      phaseNodes.forEach((phase) => {
        const packageNode = packageForDates(phase);
        moveHierarchyNode(phase, packageNode);
      });

      const matchingPhases = (node, phaseName) => {
        const packageNode = packageForDates(node);
        const candidates = phaseNodes.filter((phase) =>
          normalizeWbsLabel(phase.row.name).startsWith(phaseName)
          && (!packageNode || packageFor(phase) === packageNode),
        );
        return candidates.length ? candidates : phaseNodes.filter((phase) => normalizeWbsLabel(phase.row.name).startsWith(phaseName));
      };
      const structuralStages = nodes.filter((node) => ['raft stage', 'ground slab stage'].includes(normalizeWbsLabel(node.row.name)));
      structuralStages.forEach((stage) => {
        const candidates = matchingPhases(stage, 'substructure');
        moveHierarchyNode(stage, bestDateContainer(candidates, stage.row));
      });

      const basementLabel = /^(?:basement (?:0?1|0?2|1|2)(?: floor)?|b0?1|b0?2)$/;
      nodes.filter((node) => basementLabel.test(normalizeWbsLabel(node.row.name))).forEach((floor) => {
        const candidates = matchingPhases(floor, 'substructure');
        moveHierarchyNode(floor, bestDateContainer(candidates, floor.row));
      });

      const floorLabel = /^(?:ground floor|first floor(?: level (?:0?\d+|one))?|second floor(?: level (?:0?\d+|two))?|third floor(?: level (?:0?\d+|three))?|fourth floor(?: level (?:0?\d+|four))?|fifth floor(?: level (?:0?\d+|five))?|sixth floor(?: level (?:0?\d+|six))?|seventh floor(?: level (?:0?\d+|seven))?|level \d+|level one|level two|level three|level four|level five|level six|level seven|penthouse(?: and| &) roof|roof|roof floor)$/;
      nodes.filter((node) => floorLabel.test(normalizeWbsLabel(node.row.name))).forEach((floor) => {
        const candidates = matchingPhases(floor, 'superstructure');
        moveHierarchyNode(floor, bestDateContainer(candidates, floor.row));
      });

      const activityNodes = nodes.filter((node) => node.row.isActivity);
      activityNodes.forEach((activity) => {
        const packageNode = packageFor(activity);
        if (!packageNode || activity.parent?.level > 1) return;
        const candidates = nodes.filter((node) =>
          !node.row.isActivity && node.level === 2 && packageFor(node) === packageNode,
        );
        moveHierarchyNode(activity, bestDateContainer(candidates, activity.row) || packageNode);
      });

      const sortChildrenBySource = (node) => {
        node.children.sort((left, right) => left.sourceOrder - right.sourceOrder);
        node.children.forEach(sortChildrenBySource);
      };
      sortChildrenBySource(scope);

      const assignLevels = (node, level) => {
        node.level = Math.min(level, 5);
        node.children.forEach((child) => assignLevels(child, level + 1));
      };
      scope.children.forEach((child) => assignLevels(child, 1));
    }

    function buildHierarchy(rows) {
      const scopes = [];
      const scopeByKey = new Map();
      const stacks = new Map();

      rows.forEach((row, rowIndex) => {
        const scopeKey = `${row.assetId || row.asset}:${row.unitId || row.unit || ''}`;
        let scope = scopeByKey.get(scopeKey);
        if (!scope) {
          const entity = entityById.get(row.unitId) || entityById.get(row.assetId);
          scope = {
            id: `scope-${scopes.length}`,
            level: 0,
            row: {
              ...row,
              name: entity?.label || row.unit || row.asset,
              budgetAED: entity?.budgetAED ?? null,
              durationDays: entity?.durationDays ?? null,
              baselineStart: entity?.baselineStart || null,
              baselineFinish: entity?.baselineFinish || null,
              lateStart: entity?.lateStart || null,
              lateFinish: entity?.lateFinish || null,
              totalFloatDays: entity?.totalFloatDays ?? null,
              isScope: true,
            },
            children: [],
          };
          scopes.push(scope);
          scopeByKey.set(scopeKey, scope);
          stacks.set(scopeKey, [scope]);
        }

        const level = row.wbsLevel ?? 5;
        const stack = stacks.get(scopeKey);
        if (level === 0 && scope.children.length === 0 && !scope.row.isSourceRow) {
          scope.row = { ...row, name: scope.row.name, isScope: true, isSourceRow: true };
          return;
        }
        while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
        const parent = stack[stack.length - 1];
        const node = { id: `wbs-${scopes.indexOf(scope)}-${rowIndex}`, level, row, sourceOrder: rowIndex, parent, children: [] };
        parent.children.push(node);
        stack.push(node);
      });

      scopes.forEach(normalizeScopeHierarchy);
      return scopes;
    }

    function detectWbsFloor(name) {
      const label = normalizeWbsLabel(name);
      return WBS_FLOORS.find((floor) => floor.matches?.test(label))?.id || null;
    }

    function detectWorkPackage(name) {
      const label = normalizeWbsLabel(name);
      return WORK_PACKAGES.find((workPackage) => normalizeWbsLabel(workPackage.label) === label)?.id || null;
    }

    function buildFacetIndex(scopes) {
      const index = new Map();
      const visit = (node, inheritedPackage = null, inheritedFloor = null) => {
        const workPackage = detectWorkPackage(node.row.name) || inheritedPackage;
        const floor = detectWbsFloor(node.row.name) || inheritedFloor;
        index.set(node.row, { workPackage, floor });
        node.children.forEach((child) => visit(child, workPackage, floor));
      };
      scopes.forEach((scope) => visit(scope));
      return index;
    }

    function matchesFacets(row, facetIndex) {
      const facet = facetIndex.get(row) || {};
      return (state.workPackage === 'ALL' || facet.workPackage === state.workPackage)
        && (state.floor === 'ALL' || (state.floor === 'general' ? !facet.floor : facet.floor === state.floor));
    }

    function filterFacetHierarchy(nodes, facetIndex) {
      return nodes.flatMap((node) => {
        const children = filterFacetHierarchy(node.children, facetIndex);
        if (node.row.isScope) {
          if (children.length || (state.workPackage === 'ALL' && state.floor === 'ALL')) return [{ ...node, children }];
          return [];
        }
        if (!matchesFacets(node.row, facetIndex) && !children.length) return [];
        return [{ ...node, children }];
      });
    }

    function matchingRowsForCharts(rows, facetIndex) {
      const query = state.query.trim().toLocaleLowerCase();
      return rows.filter((row) => {
        if (!matchesFacets(row, facetIndex)) return false;
        if (!query) return true;
        return [row.name, row.asset, row.unit, row.baselineStart, row.baselineFinish, row.lateStart, row.lateFinish]
          .some((value) => String(value ?? '').toLocaleLowerCase().includes(query));
      });
    }

    function filterHierarchy(nodes, query) {
      const normalizedQuery = query.trim().toLocaleLowerCase();
      if (!normalizedQuery) return nodes;
      return nodes.flatMap((node) => {
        const children = filterHierarchy(node.children, query);
        const values = [node.row.name, node.row.asset, node.row.unit, node.row.baselineStart, node.row.baselineFinish, node.row.lateStart, node.row.lateFinish];
        const matches = values.some((value) => String(value ?? '').toLocaleLowerCase().includes(normalizedQuery));
        if (!matches && !children.length) return [];
        return [{ ...node, children: matches ? node.children : children }];
      });
    }

    function flattenVisibleHierarchy(nodes) {
      const visible = [];
      const visit = (node, depth) => {
        visible.push({ node, depth });
        if (!state.collapsed.has(node.id)) node.children.forEach((child) => visit(child, depth + 1));
      };
      nodes.forEach((node) => visit(node, 0));
      return visible;
    }

    function countActivityRows(nodes) {
      return nodes.reduce((count, node) => count + (node.row.isScope && !node.row.isSourceRow ? 0 : 1) + countActivityRows(node.children), 0);
    }

    function expandableHierarchyIds(nodes) {
      return nodes.flatMap((node) => [
        ...(node.children.length ? [node.id] : []),
        ...expandableHierarchyIds(node.children),
      ]);
    }

    const plotGroups = {
      PLOT16: data.plot16,
      PLOT14: data.plot14,
    };
    const plotUnits = Object.entries(plotGroups).flatMap(([group, plot]) =>
      (plot?.units || []).map((unit) => ({ ...unit, group, isUnit: true })),
    );
    function plotUnitGroups(group) {
      const units = plotUnits.filter((entity) => entity.group === group);
      const buildings = units.filter((entity) => /^building\b/i.test(entity.label));
      const sharedScopes = units.filter((entity) => !/^building\b/i.test(entity.label));
      const plot = plotGroups[group];
      return [
        { label: `${plot?.label || group} · Buildings (${buildings.length})`, rows: buildings },
        { label: `${plot?.label || group} · Shared scopes (${sharedScopes.length})`, rows: sharedScopes },
      ].filter((section) => section.rows.length);
    }
    function plotAssetGroups(group) {
      const plot = plotGroups[group];
      const plotAsset = data.assets.find((entity) => entity.group === group);
      return [
        ...(plotAsset ? [{ label: `${plot?.label || group} · programme summary`, rows: [plotAsset] }] : []),
        ...plotUnitGroups(group),
      ];
    }
    const allEntities = [...data.assets, ...plotUnits];
    const entityById = new Map(allEntities.map((entity) => [entity.id, entity]));
    root.classList.add('try-wbs-dashboard');

    function rowsInScope() {
      const selected = entityById.get(state.asset);
      return addHierarchyLevels(data.activities.filter((row) => {
        if (state.group !== 'ALL' && row.group !== state.group) return false;
        if (!selected) return true;
        return selected.isUnit ? row.unitId === selected.id : row.assetId === selected.id;
      }));
    }

    function filteredRows() {
      const rows = rowsInScope();
      const facetIndex = buildFacetIndex(buildHierarchy(rows));
      const query = state.query.trim().toLocaleLowerCase();
      return rows.filter((row) => matchesFacets(row, facetIndex) && (!query || [
        row.name,
        row.asset,
        row.unit,
        row.baselineStart,
        row.baselineFinish,
        row.lateStart,
        row.lateFinish,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query))));
    }

    function optionsForGroup(group) {
      if (group === 'ALL') {
        return [
          { label: 'Mansions · Villas 02–13', rows: data.assets.filter((entity) => entity.group === 'MANSIONS') },
          ...plotAssetGroups('PLOT16'),
          ...plotAssetGroups('PLOT14'),
        ];
      }
      if (group === 'MANSIONS') {
        return [{ label: 'Mansions · Villas 02–13', rows: data.assets.filter((entity) => entity.group === group) }];
      }
      return plotAssetGroups(group);
    }

    function chartEntities() {
      const selected = entityById.get(state.asset);
      if (selected) return rowsInScope();
      if (state.group === 'ALL') return data.assets;
      if (state.group === 'MANSIONS') return data.assets.filter((entity) => entity.group === state.group);
      return plotUnits.filter((entity) => entity.group === state.group);
    }

    function summaryEntity() {
      const selected = entityById.get(state.asset);
      if (selected) return selected;
      if (state.group === 'MANSIONS') return data.programSummary;
      if (state.group === 'PLOT16') return data.plot16;
      if (state.group === 'PLOT14') return data.plot14;
      return data.projectWbsSummary;
    }

    function groupLabel() {
      return GROUPS.find((group) => group.id === state.group)?.label || 'All assets';
    }

    function metric(label, value, note) {
      return `<article class="try-wbs-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></article>`;
    }

    function renderAssetSelect() {
      const groups = optionsForGroup(state.group);
      const options = groups.map((group) => `
        <optgroup label="${escapeHtml(group.label)}">
          ${group.rows.map((entity) => `<option value="${escapeHtml(entity.id)}" ${state.asset === entity.id ? 'selected' : ''}>${escapeHtml(entity.label)}</option>`).join('')}
        </optgroup>`).join('');
      return `
        <div class="try-wbs-field">
          <label for="try-wbs-asset">Asset / WBS scope</label>
          <select id="try-wbs-asset">
            <option value="ALL" ${state.asset === 'ALL' ? 'selected' : ''}>All rows in ${escapeHtml(groupLabel())}</option>
            ${options}
          </select>
        </div>`;
    }

    function renderWbsFilters(rows, facetIndex) {
      const packageCounts = new Map(WORK_PACKAGES.map((workPackage) => [workPackage.id, 0]));
      rows.forEach((row) => {
        const packageId = facetIndex.get(row)?.workPackage;
        if (packageCounts.has(packageId)) packageCounts.set(packageId, packageCounts.get(packageId) + 1);
      });
      const floorCounts = new Map();
      rows.forEach((row) => {
        const facet = facetIndex.get(row) || {};
        if (state.workPackage !== 'ALL' && facet.workPackage !== state.workPackage) return;
        const floorId = facet.floor || 'general';
        floorCounts.set(floorId, (floorCounts.get(floorId) || 0) + 1);
      });
      const packageOptions = WORK_PACKAGES.map((workPackage) => {
        const count = packageCounts.get(workPackage.id) || 0;
        return `<option value="${workPackage.id}" ${state.workPackage === workPackage.id ? 'selected' : ''} ${count === 0 ? 'disabled' : ''}>${escapeHtml(workPackage.label)} · ${formatNumber(count)}</option>`;
      }).join('');
      const floorOptions = WBS_FLOORS.filter((floor) => floorCounts.has(floor.id)).map((floor) =>
        `<option value="${floor.id}" ${state.floor === floor.id ? 'selected' : ''}>${escapeHtml(floor.label)} · ${formatNumber(floorCounts.get(floor.id))}</option>`,
      ).join('');
      const floorLabel = state.group === 'MANSIONS'
        ? 'Villa floor / level'
        : state.group === 'ALL'
          ? 'Floor / level · villas & buildings'
          : 'Building floor / level';

      return `
        <section class="try-wbs-filter-panel" aria-labelledby="try-wbs-filter-title">
          <div class="try-wbs-section-head">
            <div><p class="try-wbs-eyebrow">WBS FILTERS</p><h3 id="try-wbs-filter-title">Narrow the schedule by work package and floor</h3><p>Floor choices come from the selected villa or building&apos;s own WBS rows. Child activities stay under their source WBS branch.</p></div>
            <button type="button" class="try-wbs-tree-action" data-try-wbs-reset>Reset filters</button>
          </div>
          <div class="try-wbs-filter-grid">
            <div class="try-wbs-field"><label for="try-wbs-package">Work package</label><select id="try-wbs-package"><option value="ALL" ${state.workPackage === 'ALL' ? 'selected' : ''}>All six work packages</option>${packageOptions}</select></div>
            <div class="try-wbs-field"><label for="try-wbs-floor">${escapeHtml(floorLabel)}</label><select id="try-wbs-floor"><option value="ALL" ${state.floor === 'ALL' ? 'selected' : ''}>All floors and levels</option>${floorOptions}</select></div>
          </div>
        </section>`;
    }

    function assetCardGroups() {
      if (state.group === 'ALL') {
        return [
          { label: 'Mansions · Villas 02–13', rows: data.assets.filter((entity) => entity.group === 'MANSIONS') },
          ...plotAssetGroups('PLOT16'),
          ...plotAssetGroups('PLOT14'),
        ];
      }
      if (state.group === 'MANSIONS') {
        return [{ label: 'Mansions · Villas 02–13', rows: data.assets.filter((entity) => entity.group === state.group) }];
      }
      return plotAssetGroups(state.group);
    }

    function renderAssetCards() {
      const groups = assetCardGroups();
      const assetCount = groups.reduce((count, group) => count + group.rows.length, 0);
      return `
        <section class="try-wbs-card try-wbs-assets" aria-labelledby="try-wbs-assets-title">
          <div class="try-wbs-section-head">
            <div><p class="try-wbs-eyebrow">SOURCE ASSET ROWS</p><h3 id="try-wbs-assets-title">${escapeHtml(state.group === 'ALL' ? 'Assets in the PDF' : `${groupLabel()} · asset rows`)}</h3></div>
            <span class="try-wbs-section-meta">${assetCount} separate rows / scopes</span>
          </div>
          <div class="try-wbs-asset-sections">
            ${groups.map((group) => `
              <section class="try-wbs-asset-section" aria-label="${escapeHtml(group.label)}">
                <h4>${escapeHtml(group.label)}</h4>
                <div class="try-wbs-asset-grid">
                  ${group.rows.map((entity) => {
                    const selected = state.asset === entity.id;
                    const duration = entity.durationDays == null ? 'Duration not shown' : `${formatNumber(entity.durationDays)} days`;
                    return `<button type="button" class="try-wbs-asset-card${selected ? ' is-selected' : ''}" data-try-asset="${escapeHtml(entity.id)}" aria-pressed="${selected}">
                      <span class="try-wbs-asset-name">${escapeHtml(entity.label)}</span>
                      <span class="try-wbs-asset-value">${formatAED(entity.budgetAED)}</span>
                      <span class="try-wbs-asset-dates">${formatDate(entity.baselineStart)} <span aria-hidden="true">→</span> ${formatDate(entity.baselineFinish)}</span>
                      <span class="try-wbs-asset-duration">${escapeHtml(duration)}</span>
                    </button>`;
                  }).join('')}
                </div>
              </section>`).join('')}
          </div>
        </section>`;
    }

    function renderBudgetChart(records) {
      const budgetRows = records
        .filter((row) => Number.isFinite(Number(row.budgetAED)) && Number(row.budgetAED) > 0)
        .sort((left, right) => right.budgetAED - left.budgetAED)
        .slice(0, 9);
      if (!budgetRows.length) return '<p class="try-wbs-empty">No budget values are shown for this selection.</p>';
      const maxBudget = Math.max(...budgetRows.map((row) => row.budgetAED));
      return `
        <div class="try-wbs-chart-rows" role="list">
          ${budgetRows.map((row) => `
            <div class="try-wbs-chart-row" role="listitem">
              <span class="try-wbs-chart-label" title="${escapeHtml(row.unit && row.unit !== row.asset ? `${row.asset} · ${row.unit} · ${row.name}` : `${row.asset || ''} · ${row.name || row.label}`)}">${escapeHtml(row.unit && row.unit !== row.asset ? `${row.asset} · ${row.unit} · ${row.name}` : `${row.asset || ''} · ${row.name || row.label}`)}</span>
              <span class="try-wbs-chart-track" aria-hidden="true"><span style="width:${(row.budgetAED / maxBudget * 100).toFixed(1)}%"></span></span>
              <strong>${formatAED(row.budgetAED)}</strong>
            </div>`).join('')}
        </div>`;
    }

    function renderTimeline(records) {
      const timelineRows = records
        .filter((row) => row.baselineStart && row.baselineFinish)
        .sort((left, right) => (right.durationDays || 0) - (left.durationDays || 0))
        .slice(0, 9);
      if (!timelineRows.length) return '<p class="try-wbs-empty">No baseline dates are shown for this selection.</p>';
      const start = Math.min(...timelineRows.map((row) => dayValue(row.baselineStart)));
      const finish = Math.max(...timelineRows.map((row) => dayValue(row.baselineFinish)));
      const total = Math.max(1, finish - start);
      const marks = [0, 0.5, 1].map((fraction) => {
        const date = new Date(start + total * fraction).toISOString().slice(0, 10);
        return `<span style="left:${fraction * 100}%">${formatShortDate(date)}</span>`;
      }).join('');
      return `
        <div class="try-wbs-timeline-rows" role="list">
          ${timelineRows.map((row) => {
            const left = ((dayValue(row.baselineStart) - start) / total) * 100;
            const width = Math.max(0.7, ((dayValue(row.baselineFinish) - dayValue(row.baselineStart)) / total) * 100);
            return `<div class="try-wbs-timeline-row" role="listitem">
              <span class="try-wbs-timeline-name" title="${escapeHtml(row.unit && row.unit !== row.asset ? `${row.asset} · ${row.unit} · ${row.name}` : `${row.asset || ''} · ${row.name || row.label}`)}">${escapeHtml(row.unit && row.unit !== row.asset ? `${row.asset} · ${row.unit} · ${row.name}` : `${row.asset || ''} · ${row.name || row.label}`)}</span>
              <span class="try-wbs-timeline-track" role="img" aria-label="${escapeHtml(row.name || row.label)}: ${formatDate(row.baselineStart)} to ${formatDate(row.baselineFinish)}"><span style="left:${left.toFixed(1)}%;width:${Math.min(width, 100 - left).toFixed(1)}%"></span></span>
              <span class="try-wbs-timeline-finish">${formatDate(row.baselineFinish)}</span>
            </div>`;
          }).join('')}
        </div>
        <div class="try-wbs-timeline-axis" aria-hidden="true">${marks}</div>`;
    }

    function hierarchyGroupHeading(group) {
      if (group === 'MANSIONS') return 'Mansions · Villas 02–13';
      if (group === 'PLOT16') return 'Plot 16 · Buildings B01 and B02 · common basement separate';
      if (group === 'PLOT14') return 'Plot 14 · Buildings G01, C02, G02, C03, F, and C04 · shared scopes separate';
      return 'Source WBS';
    }

    function renderTable(nodes, totalRows, allNodes) {
      const visibleNodes = flattenVisibleHierarchy(nodes);
      const visibleActivityRows = visibleNodes.reduce((count, { node }) => count + (node.row.isScope && !node.row.isSourceRow ? 0 : 1), 0);
      const rowsMarkup = (() => {
        let activeGroup = null;
        return visibleNodes.map(({ node }) => {
          const row = node.row;
          const level = node.level;
          const colorLevel = row.isActivity ? Math.max(4, row.wbsLevel || 4) : level;
          const hasChildren = node.children.length > 0;
          const isExpanded = !state.collapsed.has(node.id);
          const branchCount = row.isScope ? countActivityRows(node.children) + (row.isSourceRow ? 1 : 0) : node.children.length;
          const rowClass = row.isScope ? 'try-wbs-scope-row' : `try-wbs-level-${colorLevel}`;
          const badgeClass = level === 0 ? 'scope' : colorLevel >= 4 ? 'activity' : `level-${colorLevel}`;
          const badgeLabel = level === 0 ? 'Villa' : colorLevel >= 4 ? 'ACT' : `L${colorLevel}`;
          const badgeDescription = level === 0 ? 'Villa scope' : colorLevel >= 4 ? 'Activity / detail' : `Level ${colorLevel}`;
          const groupHeading = row.isScope && row.group !== activeGroup
            ? `<tr class="try-wbs-group-divider"><th colspan="9" scope="colgroup">${escapeHtml(hierarchyGroupHeading(row.group))}</th></tr>`
            : '';
          if (row.isScope) activeGroup = row.group;
          const toggle = hasChildren
            ? `<button type="button" class="try-wbs-toggle" data-wbs-toggle="${node.id}" aria-expanded="${isExpanded}" aria-label="${isExpanded ? 'Collapse' : 'Expand'} ${escapeHtml(row.name)}" title="${isExpanded ? 'Collapse' : 'Expand'} ${escapeHtml(row.name)}"><span aria-hidden="true">${isExpanded ? '−' : '+'}</span></button>`
            : '<span class="try-wbs-toggle-spacer" aria-hidden="true"></span>';
          return `${groupHeading}
            <tr class="try-wbs-tree-row ${rowClass}" data-level="${colorLevel}" data-wbs-level="${level}">
              <td><span class="try-wbs-table-asset">${escapeHtml(row.asset)}${row.unit && row.unit !== row.asset ? `<small>${escapeHtml(row.unit)}</small>` : ''}</span></td>
              <td class="try-wbs-table-name" style="padding-left: ${8 + Math.max(0, level - 1) * 14}px">${toggle}<span class="try-wbs-level-badge ${badgeClass}" aria-label="${badgeDescription}" title="${badgeDescription}">${badgeLabel}</span><span class="try-wbs-tree-name">${escapeHtml(row.name)}${row.isScope ? `<small class="try-wbs-scope-summary">${formatNumber(branchCount)} WBS rows</small>` : ''}</span></td>
              <td>${formatNumber(row.durationDays)} days</td>
              <td>${formatDate(row.baselineStart)}</td>
              <td>${formatDate(row.baselineFinish)}</td>
              <td>${formatDate(row.lateStart)}</td>
              <td>${formatDate(row.lateFinish)}</td>
              <td class="try-wbs-table-money">${formatAED(row.budgetAED)}</td>
              <td>${row.totalFloatDays == null ? '—' : `${formatNumber(row.totalFloatDays)} days`}</td>
            </tr>`;
        }).join('');
      })();
      const emptyState = '<tr><td colspan="9" class="try-wbs-empty">No WBS rows match this search.</td></tr>';

      return `
        <section class="try-wbs-card try-wbs-register" aria-labelledby="try-wbs-register-title">
          <div class="try-wbs-section-head try-wbs-register-head">
            <div><p class="try-wbs-eyebrow">PDF SCHEDULE REGISTER</p><h3 id="try-wbs-register-title">WBS hierarchy</h3><p>Each source row retains its villa, parent WBS branch, and original source order.</p></div>
            <div class="try-wbs-tree-actions" role="group" aria-label="WBS hierarchy controls">
              <button type="button" class="try-wbs-tree-action" data-wbs-expand="all">Expand all</button>
              <button type="button" class="try-wbs-tree-action" data-wbs-expand="none">Collapse all</button>
              <button type="button" class="try-wbs-export" data-try-export>Export CSV</button>
            </div>
          </div>
          <div class="try-wbs-register-tools">
            <label for="try-wbs-search">Search this WBS scope</label>
            <input id="try-wbs-search" type="search" value="${escapeHtml(state.query)}" placeholder="Search WBS description or asset" autocomplete="off">
          </div>
          <div class="try-wbs-level-legend" aria-label="WBS hierarchy level colors">
            <span><i class="try-wbs-level-badge scope">Villa</i>Villa / scope · blue</span>
            <span><i class="try-wbs-level-badge level-1">L1</i>Main work package · red</span>
            <span><i class="try-wbs-level-badge level-2">L2</i>Phase / sub-package · cyan</span>
            <span><i class="try-wbs-level-badge level-3">L3</i>Stage / floor · magenta</span>
            <span><i class="try-wbs-level-badge activity">ACT</i>Activity / detail · white</span>
          </div>
          <div class="try-wbs-results" role="status" aria-live="polite">Showing ${formatNumber(visibleActivityRows)} visible of ${formatNumber(totalRows)} matching WBS rows across ${formatNumber(nodes.length)} assets / scopes</div>
          <div class="try-wbs-table-wrap" role="region" aria-label="PDF WBS schedule hierarchy" tabindex="0">
            <table class="try-wbs-table">
              <caption>Construction PDF · Rev 09 · Costs in AED. Parent and child WBS values are both retained; do not add them together.</caption>
              <thead><tr><th scope="col">Asset / scope</th><th scope="col">WBS description · hierarchy level</th><th scope="col">Duration</th><th scope="col">BL start</th><th scope="col">BL finish</th><th scope="col">Late start</th><th scope="col">Late finish</th><th scope="col">Budgeted total cost</th><th scope="col">Total float</th></tr></thead>
              <tbody>${rowsMarkup || emptyState}</tbody>
            </table>
          </div>
        </section>`;
    }


    function render() {
      const allScopeRows = rowsInScope();
      const allHierarchy = buildHierarchy(allScopeRows);
      if (!state.treeInitialized) {
        state.collapsed = new Set(allHierarchy.slice(1).map((scope) => scope.id));
        state.treeInitialized = true;
      }
      const facetIndex = buildFacetIndex(allHierarchy);
      const visibleHierarchy = filterFacetHierarchy(filterHierarchy(allHierarchy, state.query), facetIndex);
      const selected = entityById.get(state.asset);
      const summary = summaryEntity();
      const chartRows = matchingRowsForCharts(allScopeRows, facetIndex);
      const matchingCount = countActivityRows(visibleHierarchy);
      const valueLabel = state.asset === 'ALL' && state.group === 'ALL' ? 'PDF programme summary row' : selected ? 'Selected source WBS summary row' : 'Source programme summary row';
      const rowCountNote = state.workPackage !== 'ALL' || state.floor !== 'ALL'
        ? `${groupLabel()} · current work package / floor filters`
        : selected ? `WBS rows for ${selected.label}` : `${groupLabel()} · source order`;
      const programWindow = `${formatDate(summary.baselineStart)} → ${formatDate(summary.baselineFinish)}`;
      const updateDate = data.sources?.[0]?.updateDate || data.source?.updateDate;
      const availableGroups = options.mansionOnly ? GROUPS.filter((group) => group.id === 'MANSIONS') : GROUPS;
      const assetGroupMarkup = availableGroups.map((group) => `<button type="button" class="try-wbs-group${state.group === group.id ? ' is-selected' : ''}" data-try-group="${group.id}" aria-pressed="${state.group === group.id}"><strong>${escapeHtml(group.label)}</strong><small>${escapeHtml(group.note)}</small></button>`).join('');
      const assetSummaryNote = state.group === 'ALL'
        ? 'Each card is a source summary row; values are not combined.'
        : 'Values are copied from the matching asset summary rows in the PDF.';

      root.innerHTML = `
        <div class="try-wbs-page">
          <header class="try-wbs-hero">
            <div><p class="try-wbs-eyebrow">KETURAH RESORT · CONSTRUCTION · REV 09</p><h2>WBS programme explorer</h2><p>Explore the assets, WBS schedule rows, and baseline values exactly as listed in the construction PDF.</p></div>
            <span class="try-wbs-source-chip">PDF data date · ${formatDate(updateDate)}</span>
          </header>
          <section class="try-wbs-metrics" aria-label="Selected source summary">
            ${metric('Budgeted total cost', formatAED(summary.budgetAED), valueLabel)}
            ${metric('Baseline duration', summary.durationDays == null ? 'Not shown' : `${formatNumber(summary.durationDays)} days`, 'As listed in the source summary row')}
            ${metric('Matching WBS rows', formatNumber(matchingCount), rowCountNote)}
            ${metric('Baseline window', programWindow, 'BL project start → finish')}
          </section>
          <div class="try-wbs-source-note" role="note"><strong>Source-only view</strong><span>Baseline and late dates, duration, budgeted cost, and total float come from the PDF. WBS parent and child rows overlap; the chart does not add them together, and no actual-progress values are inferred.</span></div>
          <section class="try-wbs-controls" aria-labelledby="try-wbs-controls-title">
            <div class="try-wbs-section-head"><div><p class="try-wbs-eyebrow">NAVIGATE THE SOURCE</p><h3 id="try-wbs-controls-title">Choose a WBS scope</h3></div><span class="try-wbs-section-meta">${formatNumber(allScopeRows.length)} rows in view</span></div>
            <div class="try-wbs-group-list" role="group" aria-label="Filter by PDF asset group">${assetGroupMarkup}</div>
            <div class="try-wbs-select-row">${renderAssetSelect()}<span class="try-wbs-scope-copy">${escapeHtml(assetSummaryNote)}</span></div>
          </section>
          ${renderWbsFilters(allScopeRows, facetIndex)}
          ${renderAssetCards()}
          <section class="try-wbs-chart-grid" aria-label="WBS charts">
            <article class="try-wbs-card try-wbs-chart-card"><div class="try-wbs-section-head"><div><p class="try-wbs-eyebrow">SOURCE COST ROWS</p><h3>Budgeted cost by WBS row</h3></div><span class="try-wbs-section-meta">AED · source values</span></div>${renderBudgetChart(chartRows)}<p class="try-wbs-chart-note">Bars compare individual source rows. Parent and child rows overlap and are not additive.</p></article>
            <article class="try-wbs-card try-wbs-chart-card"><div class="try-wbs-section-head"><div><p class="try-wbs-eyebrow">BASELINE DATES</p><h3>WBS programme windows</h3></div><span class="try-wbs-section-meta">BL start → finish</span></div>${renderTimeline(chartRows)}<p class="try-wbs-chart-note">Showing source summary rows or the longest WBS windows in this selection; no progress is implied.</p></article>
          </section>
          ${renderTable(visibleHierarchy, matchingCount, allHierarchy)}
          <p class="try-wbs-footnote">Source: Keturah Resort Program Rev 09 · Construction PDF · Data date ${formatDate(updateDate)}. WBS names and values are displayed from the supplied schedule data.</p>
        </div>`;

      root.querySelectorAll('[data-wbs-expand]').forEach((button) => {
        button.addEventListener('click', () => {
          state.collapsed = button.getAttribute('data-wbs-expand') === 'none'
            ? new Set(expandableHierarchyIds(allHierarchy))
            : new Set();
          state.treeInitialized = true;
          render();
        });
      });
      root.querySelectorAll('[data-wbs-toggle]').forEach((button) => {
        button.addEventListener('click', () => {
          const nodeId = button.getAttribute('data-wbs-toggle');
          if (state.collapsed.has(nodeId)) state.collapsed.delete(nodeId);
          else state.collapsed.add(nodeId);
          state.treeInitialized = true;
          render();
        });
      });
      root.querySelectorAll('[data-try-group]').forEach((button) => {
        button.addEventListener('click', () => {
          state.group = button.getAttribute('data-try-group') || 'ALL';
          state.asset = 'ALL';
          state.workPackage = 'ALL';
          state.floor = 'ALL';
          state.collapsed = new Set();
          state.treeInitialized = false;
          render();
        });
      });
      root.querySelector('#try-wbs-asset').addEventListener('change', (event) => {
        state.asset = event.currentTarget.value;
        const selectedEntity = entityById.get(state.asset);
        if (selectedEntity) state.group = selectedEntity.group;
        state.workPackage = 'ALL';
        state.floor = 'ALL';
        state.collapsed = new Set();
        state.treeInitialized = true;
        state.page = 1;
        render();
      });
      root.querySelectorAll('[data-try-asset]').forEach((button) => {
        button.addEventListener('click', () => {
          const entity = entityById.get(button.getAttribute('data-try-asset'));
          if (!entity) return;
          state.group = entity.group;
          state.asset = entity.id;
          state.workPackage = 'ALL';
          state.floor = 'ALL';
          state.collapsed = new Set();
          state.treeInitialized = true;
          render();
        });
      });
      root.querySelector('#try-wbs-package').addEventListener('change', (event) => {
        state.workPackage = event.currentTarget.value;
        state.floor = 'ALL';
        state.collapsed = new Set();
        state.treeInitialized = true;
        render();
      });
      root.querySelector('#try-wbs-floor').addEventListener('change', (event) => {
        state.floor = event.currentTarget.value;
        state.collapsed = new Set();
        state.treeInitialized = true;
        render();
      });
      root.querySelector('[data-try-wbs-reset]').addEventListener('click', () => {
        state.group = options.mansionOnly ? 'MANSIONS' : 'ALL';
        state.asset = 'ALL';
        state.query = '';
        state.workPackage = 'ALL';
        state.floor = 'ALL';
        state.collapsed = new Set();
          state.treeInitialized = false;
        render();
      });
      root.querySelector('#try-wbs-search').addEventListener('input', (event) => {
        const start = event.currentTarget.selectionStart;
        const end = event.currentTarget.selectionEnd;
        state.query = event.currentTarget.value;
        state.page = 1;
        state.collapsed = new Set();
        state.treeInitialized = true;
        render();
        const search = root.querySelector('#try-wbs-search');
        search.focus();
        search.setSelectionRange(start, end);
      });
      root.querySelector('[data-try-export]').addEventListener('click', () => {
        const exportRows = [
          ['Asset', 'WBS scope', 'WBS description', 'Duration (days)', 'BL start', 'BL finish', 'Late start', 'Late finish', 'Budgeted total cost (AED)', 'Total float (days)'],
          ...filteredRows().map((row) => [row.asset, row.unit || '', row.name, row.durationDays ?? '', row.baselineStart || '', row.baselineFinish || '', row.lateStart || '', row.lateFinish || '', row.budgetAED ?? '', row.totalFloatDays ?? '']),
        ];
        const csv = '\uFEFF' + exportRows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `keturah-construction-wbs-${state.group.toLocaleLowerCase()}-${state.asset === 'ALL' ? 'all' : state.asset}.csv`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      });
    }

    render();
  }

  window.renderConstructionTryErrorDashboard = createDashboard;
})();
