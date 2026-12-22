(() => {
  const DATA_URL = './construction-data.json';
  const PAGE_SIZE = 25;
  const KEY_WORK_PACKAGES = [
    'Concrete Structure Works',
    'Internal Finishing',
    'MEP Works',
    'External Works',
    'External Facade & finishing',
    'Lift Works',
    'Staircase 1 & 2',
  ];
  const TRY_ERROR_BUILDING_TYPES = [
    { id: 'villa', label: 'Villa / mansion' },
    { id: 'plot-building', label: 'Plot buildings' },
    { id: 'shared', label: 'Common basement' },
    { id: 'plot-wide', label: 'Plot-wide works' },
  ];
  const TRY_ERROR_STAGES = [
    { id: 'raft', label: 'Raft & foundations', shortLabel: 'Raft', tone: 'raft' },
    { id: 'basement', label: 'Basement & enabling', shortLabel: 'Basement', tone: 'basement' },
    { id: 'structure', label: 'Structure · floor by floor', shortLabel: 'Structure', tone: 'structure' },
    { id: 'finishes', label: 'Finishes · floor by floor', shortLabel: 'Finishes', tone: 'finishes' },
    { id: 'services', label: 'MEP & services', shortLabel: 'MEP', tone: 'services' },
    { id: 'external', label: 'Facade & external works', shortLabel: 'External', tone: 'external' },
    { id: 'vertical', label: 'Lifts & staircases', shortLabel: 'Vertical', tone: 'vertical' },
    { id: 'other', label: 'General / uncategorized', shortLabel: 'General', tone: 'other' },
  ];
  const TRY_ERROR_FLOORS = [
    { id: 'b2', label: 'Basement 02' },
    { id: 'b1', label: 'Basement 01' },
    { id: 'ground', label: 'Ground floor' },
    { id: 'first', label: 'First floor' },
    { id: 'second', label: 'Second floor' },
    { id: 'third', label: 'Third floor' },
    { id: 'fourth', label: 'Fourth floor' },
    { id: 'fifth', label: 'Fifth floor' },
    { id: 'sixth', label: 'Sixth floor' },
    { id: 'seventh', label: 'Seventh floor' },
    { id: 'roof', label: 'Roof / terrace' },
    { id: 'general', label: 'General / floor not stated' },
  ];
  let datasetPromise;

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

  const formatNumber = (value) => Number(value).toLocaleString('en-AE');
  const formatAED = (value) => `AED ${formatNumber(value)}`;
  const formatDate = (value) => new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
  const formatShortDate = (value) => new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
  const daysBetween = (start, finish) => (new Date(`${finish}T00:00:00Z`) - new Date(`${start}T00:00:00Z`)) / 86400000;
  const floatBand = (days) => days <= 60 ? 'near' : days <= 180 ? 'watch' : 'comfortable';
  const floatLabel = (days) => days <= 60 ? 'Low · ≤60d' : days <= 180 ? 'Moderate · 61–180d' : 'Comfortable · >180d';

  function tryErrorBuildingType(row) {
    if (row.group === 'MANSIONS') return 'villa';
    if (/common basement/i.test(row.unit || '')) return 'shared';
    if (/plot-wide/i.test(row.unit || '')) return 'plot-wide';
    return 'plot-building';
  }

  function tryErrorStage(row) {
    const name = (row.name || '').toLocaleLowerCase();
    if (/\braft\b|foundation|piling|pile cap/.test(name)) return 'raft';
    if (/basement|retaining|excavat|dewater|backfill|sump|water tank|ramp wall|substructure/.test(name)) return 'basement';
    if (/\bmep\b|hvac|electrical|plumbing|fire.?fighting|drainage|telecom|lighting|service room/.test(name)) return 'services';
    if (/facade|elevation|external|landscape|interlock|swimming pool|parking|signage|glazing|bmu/.test(name)) return 'external';
    if (/\blift\b|staircase|stair case|\bstairs\b|chute/.test(name)) return 'vertical';
    if (/finish|painting|tiling|joinery|ceiling|plaster|flooring|waterproof/.test(name)) return 'finishes';
    if (/structure|concrete|column|shear wall|core|beam|slab|floor|level|roof/.test(name)) return 'structure';
    return 'other';
  }

  function tryErrorFloor(row) {
    const name = (row.name || '').toLocaleLowerCase().replace(/fivth/g, 'fifth');
    if (/\bbasement\s*\(?\s*0?2\s*\)?\b|\bb0?2\b/.test(name)) return 'b2';
    if (/\bbasement\s*\(?\s*0?1\s*\)?\b|\bb0?1\b/.test(name)) return 'b1';
    if (/\bground\b/.test(name)) return 'ground';
    if (/\b(first|1st)\b|\blevel[\s-]*0?1\b|\blevel\s*one\b/.test(name)) return 'first';
    if (/\b(second|2nd)\b|\blevel[\s-]*0?2\b|\blevel\s*two\b/.test(name)) return 'second';
    if (/\b(third|3rd)\b|\blevel[\s-]*0?3\b/.test(name)) return 'third';
    if (/\b(fourth|4th)\b|\blevel[\s-]*0?4\b/.test(name)) return 'fourth';
    if (/\b(fifth|5th|fivth)\b|\blevel[\s-]*0?5\b/.test(name)) return 'fifth';
    if (/\b(sixth|6th|six)\b|\blevel[\s-]*0?6\b/.test(name)) return 'sixth';
    if (/\b(seventh|7th|seven)\b|\blevel[\s-]*0?7\b/.test(name)) return 'seventh';
    if (/\broof\b|terrace|penthouse|top roof/.test(name)) return 'roof';
    return 'general';
  }

  function tryErrorScopeLabel(row) {
    if (row.group === 'MANSIONS') return 'Mansions 02–13';
    return row.group === 'PLOT16' ? 'Plot 16' : 'Plot 14';
  }

  function tryErrorAssetLabel(row) {
    return row.group === 'MANSIONS' ? row.asset : row.unit || row.asset;
  }

  function normalizePlot14BuildingF(data) {
    const plot = data.plot14;
    const c03 = plot?.units?.find((unit) => unit.id === 'plot14-c03');
    if (!plot || !c03 || plot.units.some((unit) => unit.id === 'plot14-f')) return data;

    const startIndex = data.activities.findIndex((row) =>
      row.group === 'PLOT14' && row.unitId === c03.id && row.name === 'Building F',
    );
    if (startIndex < 0) return data;

    const existingUnitLabels = new Set(plot.units.filter((unit) => unit.id !== c03.id).map((unit) => unit.label));
    const boundaryIndex = data.activities.findIndex((row, index) =>
      index > startIndex && row.group === 'PLOT14' && existingUnitLabels.has(row.name),
    );
    const endIndex = boundaryIndex < 0 ? data.activities.length : boundaryIndex;
    const buildingRows = data.activities.slice(startIndex, endIndex).filter((row) =>
      row.group === 'PLOT14' && row.unitId === c03.id,
    );
    const summary = buildingRows[0];
    if (!summary) return data;

    const buildingF = {
      id: 'plot14-f',
      label: 'Building F',
      name: 'Building F',
      durationDays: summary.durationDays,
      baselineStart: summary.baselineStart,
      baselineFinish: summary.baselineFinish,
      lateStart: summary.lateStart,
      lateFinish: summary.lateFinish,
      budgetAED: summary.budgetAED,
      totalFloatDays: summary.totalFloatDays,
      scheduleLineCount: buildingRows.length,
      sourceId: summary.sourceId,
    };
    const activities = data.activities.map((row, index) =>
      index >= startIndex && index < endIndex && row.group === 'PLOT14' && row.unitId === c03.id
        ? { ...row, unitId: buildingF.id, unit: buildingF.label }
        : row,
    );
    const c03Count = activities.filter((row) => row.group === 'PLOT14' && row.unitId === c03.id).length;
    const units = plot.units.map((unit) => unit.id === c03.id
      ? { ...unit, scheduleLineCount: c03Count }
      : unit);
    const c04Index = units.findIndex((unit) => unit.id === 'plot14-c04');
    units.splice(c04Index < 0 ? units.length : c04Index, 0, buildingF);

    const unitSourceId = (unit) => activities.find((row) => row.group === 'PLOT14' && row.unitId === unit.id)?.sourceId;
    const unitSummaryTotalAED = units.reduce((sum, unit) => sum + (unit.budgetAED || 0), 0);
    const sourceReconciliations = (plot.sourceReconciliations || []).map((source) => {
      const sourceTotal = units.reduce((sum, unit) =>
        unitSourceId(unit) === source.sourceId ? sum + (unit.budgetAED || 0) : sum,
      0);
      return {
        ...source,
        unitSummaryTotalAED: sourceTotal,
        varianceAED: sourceTotal - source.programBudgetAED,
      };
    });
    const normalizedPlot = {
      ...plot,
      units,
      unitSummaryTotalAED,
      unitSummaryVarianceAED: unitSummaryTotalAED - plot.budgetAED,
      sourceReconciliations,
    };
    const fileTwo = sourceReconciliations.find((source) => source.sourceId === 'plot-14-part2');
    const extractionNote = data.source?.extractionNote?.replace(
      /Plot 14 source totals are retained per file;.*$/,
      `Plot 14 source totals are retained per file, and Building F is listed separately from Building C03. File 2 unit summary costs total AED ${fileTwo?.unitSummaryTotalAED?.toLocaleString('en-AE')} versus its program summary AED ${fileTwo?.programBudgetAED?.toLocaleString('en-AE')} (difference AED ${Math.abs(fileTwo?.varianceAED || 0).toLocaleString('en-AE')}). This source discrepancy is surfaced in the dashboard rather than silently adjusted.`,
    );

    return {
      ...data,
      source: data.source ? { ...data.source, extractionNote } : data.source,
      plot14: normalizedPlot,
      activities,
    };
  }

  function getDataset() {
    if (!datasetPromise) {
      datasetPromise = fetch(DATA_URL)
        .then((response) => {
          if (!response.ok) throw new Error(`Schedule data request failed (${response.status})`);
          return response.json();
        })
        .then(normalizePlot14BuildingF)
        .catch((error) => {
          datasetPromise = null;
          throw error;
        });
    }
    return datasetPromise;
  }

  function renderDashboard(root, data, options = {}) {
    const enhanced = options.enhanced === true;
    const state = {
      scope: 'ALL', asset: 'ALL', unit: 'ALL', query: '', float: 'all', page: 1,
      tryAssetGroup: 'ALL', tryAsset: 'ALL',
      tryBuildingType: 'ALL', tryBuilding: 'ALL', tryStage: 'ALL', tryFloor: 'ALL',
    };
    const assets = data.assets;
    const assetById = new Map(assets.map((asset) => [asset.id, asset]));
    const plotAssetsByGroup = new Map(assets.filter((asset) => asset.group.startsWith('PLOT')).map((asset) => [asset.group, asset]));
    const sourceById = new Map(data.sources.map((source) => [source.id, source]));

    function scopeData(group) {
      return group?.startsWith('PLOT') ? data[group.toLocaleLowerCase()] || null : null;
    }

    function analyticsActivities(excludedFilters = []) {
      const excluded = new Set(excludedFilters);
      return scopedActivities().filter((row) => {
        if (!enhanced) return true;
        if (!excluded.has('buildingType') && state.tryBuildingType !== 'ALL' && tryErrorBuildingType(row) !== state.tryBuildingType) return false;
        if (!excluded.has('building') && state.tryBuilding !== 'ALL' && row.unit !== state.tryBuilding) return false;
        if (!excluded.has('stage') && state.tryStage !== 'ALL' && tryErrorStage(row) !== state.tryStage) return false;
        if (!excluded.has('floor') && state.tryFloor !== 'ALL' && tryErrorFloor(row) !== state.tryFloor) return false;
        return true;
      });
    }

    function assetsInScope() {
      return state.scope === 'ALL'
        ? assets
        : assets.filter((asset) => asset.group === state.scope);
    }

    function currentAsset() {
      if (state.asset !== 'ALL') return assetById.get(state.asset) || null;
      return plotAssetsByGroup.get(state.scope) || null;
    }

    function currentUnit() {
      const asset = currentAsset();
      const plot = asset ? scopeData(asset.group) : null;
      if (!plot || state.unit === 'ALL') return null;
      return plot.units.find((unit) => unit.id === state.unit) || null;
    }

    function chartAssets() {
      const unit = currentUnit();
      if (unit) return [unit];
      const asset = currentAsset();
      if (asset) return [asset];
      return assetsInScope();
    }

    function scopedActivities() {
      if (enhanced) {
        return data.activities.filter((row) => {
          if (state.tryAssetGroup !== 'ALL' && row.group !== state.tryAssetGroup) return false;
          if (state.tryAsset !== 'ALL') {
            const isPortfolioAsset = assetById.has(state.tryAsset);
            if (isPortfolioAsset ? row.assetId !== state.tryAsset : row.unitId !== state.tryAsset) return false;
          }
          return true;
        });
      }
      const selectedAsset = currentAsset();
      const selectedUnit = currentUnit();
      const allowedAssetIds = new Set(selectedAsset ? [selectedAsset.id] : assetsInScope().map((asset) => asset.id));
      return data.activities.filter((row) => {
        if (!allowedAssetIds.has(row.assetId)) return false;
        if (selectedUnit && row.unitId !== selectedUnit.id) return false;
        return true;
      });
    }

    function filteredActivities() {
      const query = state.query.trim().toLocaleLowerCase();
      return analyticsActivities().filter((row) => {
        if (state.float !== 'all' && floatBand(row.totalFloatDays) !== state.float) return false;
        if (query && !`${row.name} ${row.asset} ${row.unit} ${row.baselineStart} ${row.baselineFinish} ${row.lateStart} ${row.lateFinish}`.toLocaleLowerCase().includes(query)) return false;
        return true;
      }).sort((left, right) => left.baselineStart.localeCompare(right.baselineStart) || left.asset.localeCompare(right.asset) || left.name.localeCompare(right.name));
    }

    function metric(label, value, note) {
      return `<article class="construction-metric"><span class="construction-metric-label">${escapeHtml(label)}</span><strong class="construction-metric-value">${escapeHtml(value)}</strong><span class="construction-metric-note">${escapeHtml(note)}</span></article>`;
    }

    function renderTryErrorFilters() {
      const scopedRows = scopedActivities();
      const typeRows = state.tryBuildingType === 'ALL'
        ? scopedRows
        : scopedRows.filter((row) => tryErrorBuildingType(row) === state.tryBuildingType);
      const buildings = [...new Set(typeRows.map((row) => row.unit || row.asset))].sort((left, right) => left.localeCompare(right));
      const selectedBuildingRows = state.tryBuilding === 'ALL'
        ? typeRows
        : typeRows.filter((row) => (row.unit || row.asset) === state.tryBuilding);
      const floors = TRY_ERROR_FLOORS.filter((floor) => selectedBuildingRows.some((row) => tryErrorFloor(row) === floor.id));
      const assetGroups = state.tryAssetGroup === 'ALL' ? ['MANSIONS', 'PLOT16', 'PLOT14'] : [state.tryAssetGroup];
      const assetOptions = assetGroups.map((group) => {
        if (group === 'MANSIONS') {
          return { label: 'Mansions 02–13', options: assets.filter((asset) => asset.group === group).map((asset) => ({ id: asset.id, label: asset.label })) };
        }
        const plot = scopeData(group);
        return { label: group === 'PLOT16' ? 'Plot 16' : 'Plot 14', options: (plot?.units || []).map((unit) => ({ id: unit.id, label: unit.label })) };
      });
      const assetOptionMarkup = assetOptions.map((group) => `<optgroup label="${group.label}">${group.options.map((option) => `<option value="${option.id}" ${state.tryAsset === option.id ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}</optgroup>`).join('');
      const assetSelectionLabel = state.tryAssetGroup === 'ALL' ? 'All assets in this portfolio' : state.tryAssetGroup === 'MANSIONS' ? 'All mansions in selection' : `All ${state.tryAssetGroup === 'PLOT16' ? 'Plot 16' : 'Plot 14'} scopes`;
      return `
        <section class="try-analytics-filter-panel" aria-labelledby="try-analytics-filter-title">
          <div class="try-analytics-panel-heading">
            <div><p class="construction-kicker">ANALYSIS CONTROLS</p><h3 class="construction-card-title" id="try-analytics-filter-title">Filter programme scope and WBS detail</h3><p class="construction-card-subtitle">Narrow the charts and schedule register by portfolio, asset, building type, work package, floor, keyword, or float band.</p></div>
            <button type="button" class="construction-action" data-try-reset>Clear analysis filters</button>
          </div>
          <div class="try-analytics-filters">
            <div class="construction-filter"><label for="try-asset-group">Asset portfolio</label><select id="try-asset-group"><option value="ALL" ${state.tryAssetGroup === 'ALL' ? 'selected' : ''}>All assets</option><option value="MANSIONS" ${state.tryAssetGroup === 'MANSIONS' ? 'selected' : ''}>Mansions 02–13</option><option value="PLOT16" ${state.tryAssetGroup === 'PLOT16' ? 'selected' : ''}>Plot 16</option><option value="PLOT14" ${state.tryAssetGroup === 'PLOT14' ? 'selected' : ''}>Plot 14</option></select></div>
            <div class="construction-filter"><label for="try-asset">Asset / building</label><select id="try-asset"><option value="ALL">${assetSelectionLabel}</option>${assetOptionMarkup}</select></div>
            <div class="construction-filter"><label for="try-building-type">Building type</label><select id="try-building-type"><option value="ALL">All building types</option>${TRY_ERROR_BUILDING_TYPES.map((type) => `<option value="${type.id}" ${state.tryBuildingType === type.id ? 'selected' : ''}>${type.label}</option>`).join('')}</select></div>
            <div class="construction-filter"><label for="try-building">Building / scope detail</label><select id="try-building"><option value="ALL">All matching scopes</option>${buildings.map((building) => `<option value="${escapeHtml(building)}" ${state.tryBuilding === building ? 'selected' : ''}>${escapeHtml(building)}</option>`).join('')}</select></div>
            <div class="construction-filter"><label for="try-stage">Activity / work package</label><select id="try-stage"><option value="ALL">All work packages</option>${TRY_ERROR_STAGES.map((stage) => `<option value="${stage.id}" ${state.tryStage === stage.id ? 'selected' : ''}>${stage.label}</option>`).join('')}</select></div>
            <div class="construction-filter"><label for="try-floor">Floor / zone (${floors.length} available)</label><select id="try-floor"><option value="ALL">All floors and zones</option>${floors.map((floor) => `<option value="${floor.id}" ${state.tryFloor === floor.id ? 'selected' : ''}>${floor.label}</option>`).join('')}</select></div>
          </div>
        </section>`;
    }

    function summarizeTryErrorStages(rows) {
      return TRY_ERROR_STAGES.map((stage) => {
        const stageRows = rows.filter((row) => tryErrorStage(row) === stage.id);
        if (!stageRows.length) return null;
        return {
          ...stage,
          rows: stageRows,
          budgetAED: stageRows.reduce((sum, row) => sum + Number(row.budgetAED || 0), 0),
          baselineStart: stageRows.reduce((date, row) => row.baselineStart < date ? row.baselineStart : date, stageRows[0].baselineStart),
          baselineFinish: stageRows.reduce((date, row) => row.baselineFinish > date ? row.baselineFinish : date, stageRows[0].baselineFinish),
        };
      }).filter(Boolean);
    }

    function renderTryErrorMetrics(rows, data) {
      const filteredBudget = rows.reduce((sum, row) => sum + Number(row.budgetAED || 0), 0);
      const minFloat = rows.reduce((min, row) => Math.min(min, Number(row.totalFloatDays)), Number.POSITIVE_INFINITY);
      return `
        <div class="construction-metric-grid try-analytics-metrics" aria-label="Construction programme summary">
          ${metric('Program budget', formatAED(data.projectWbsSummary.budgetAED), 'Keturah Resort Rev 09 source summary')}
          ${metric('Filtered WBS row sum', formatAED(filteredBudget), 'Matching rows; parent and child values overlap')}
          ${metric('Rows matched', formatNumber(rows.length), 'After all selected filters')}
          ${metric('Min total float', Number.isFinite(minFloat) ? `${formatNumber(minFloat)} days` : '—', 'Lowest float among matching rows')}
        </div>`;
    }

    function renderTryErrorCharts(rows) {
      if (!rows.length) {
        return `<div class="construction-insight-grid"><section class="construction-insight-card"><p class="try-chart-empty">No schedule rows match these filters.</p></section><section class="construction-insight-card"><p class="try-chart-empty">Clear or adjust the filters to view baseline windows.</p></section></div>`;
      }
      const stages = summarizeTryErrorStages(rows);
      const budgetStages = [...stages].sort((left, right) => right.budgetAED - left.budgetAED);
      const maxBudget = Math.max(1, ...budgetStages.map((stage) => stage.budgetAED));
      const rangeStart = rows.reduce((date, row) => row.baselineStart < date ? row.baselineStart : date, rows[0].baselineStart);
      const rangeEnd = rows.reduce((date, row) => row.baselineFinish > date ? row.baselineFinish : date, rows[0].baselineFinish);
      const rangeDays = Math.max(1, daysBetween(rangeStart, rangeEnd));
      const axisMarks = [0, 0.5, 1].map((fraction) => {
        const date = new Date(Date.parse(`${rangeStart}T00:00:00Z`) + rangeDays * fraction * 86400000).toISOString().slice(0, 10);
        return `<span style="left:${(fraction * 100).toFixed(2)}%">${formatShortDate(date)}</span>`;
      }).join('');
      const budgetRows = budgetStages.map((stage) => `
        <div class="construction-budget-row" role="listitem">
          <span class="construction-budget-label">${escapeHtml(stage.label)}</span>
          <span class="construction-budget-track" aria-hidden="true"><span class="construction-budget-fill" style="width:${(stage.budgetAED / maxBudget * 100).toFixed(2)}%"></span></span>
          <strong class="construction-budget-value">${(stage.budgetAED / 1000000).toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</strong>
        </div>`).join('');
      const timelineRows = [...stages].sort((left, right) => left.baselineStart.localeCompare(right.baselineStart)).map((stage) => {
        const left = daysBetween(rangeStart, stage.baselineStart) / rangeDays * 100;
        const width = Math.max(0.7, daysBetween(stage.baselineStart, stage.baselineFinish) / rangeDays * 100);
        return `
          <div class="construction-timeline-row" role="listitem">
            <span class="construction-timeline-label">${escapeHtml(stage.shortLabel)}</span>
            <div class="construction-timeline-track" role="img" aria-label="${escapeHtml(stage.label)}: ${formatDate(stage.baselineStart)} to ${formatDate(stage.baselineFinish)}">
              <span class="construction-timeline-bar" style="left:${left.toFixed(2)}%;width:${Math.min(width, 100 - left).toFixed(2)}%"></span>
            </div>
            <span class="construction-timeline-date">${formatDate(stage.baselineFinish)}</span>
          </div>`;
      }).join('');
      return `
        <div class="construction-insight-grid try-analytics-chart-grid">
          <section class="construction-insight-card" aria-labelledby="try-budget-chart-title">
            <div class="construction-insight-heading">
              <div><p class="construction-kicker">BUDGET PROFILE</p><h3 class="construction-insight-title" id="try-budget-chart-title">Budgeted cost by work package</h3></div>
              <span class="construction-insight-unit">AED · matched WBS rows</span>
            </div>
            <div class="construction-budget-list" role="list">${budgetRows}</div>
            <p class="construction-chart-footnote">Work-package categories are inferred from activity wording. Parent and child WBS costs overlap and must not be added together.</p>
          </section>
          <section class="construction-insight-card" aria-labelledby="try-timeline-title">
            <div class="construction-insight-heading">
              <div><p class="construction-kicker">BASELINE DATES</p><h3 class="construction-insight-title" id="try-timeline-title">WBS programme windows</h3></div>
              <span class="construction-insight-unit">${formatShortDate(rangeStart)} — ${formatShortDate(rangeEnd)}</span>
            </div>
            <div class="construction-timeline-list" role="list">${timelineRows}</div>
            <div class="construction-timeline-axis" aria-hidden="true">${axisMarks}</div>
            <p class="construction-chart-footnote">Bars span the earliest baseline start to latest baseline finish in each matching work-package category.</p>
          </section>
        </div>`;
    }

    function renderScopeSwitch() {
      const scopes = [
        { id: 'ALL', label: 'Combined view', note: 'Mansions + Plots 16 & 14' },
        { id: 'MANSIONS', label: 'Mansions 02–13', note: '12 assets' },
        { id: 'PLOT16', label: 'Plot 16', note: 'B02 · B01 · common' },
        { id: 'PLOT14', label: 'Plot 14 · both files', note: '5 buildings · excavation · common basement' }
      ];
      return `
        <div class="construction-scope-switch" role="group" aria-label="Choose programme scope">
          ${scopes.map((scope) => `
            <button type="button" class="construction-scope-button" data-scope="${scope.id}" aria-pressed="${state.scope === scope.id}">
              <span>${scope.label}</span><small>${scope.note}</small>
            </button>`).join('')}
        </div>`;
    }

    function renderAssetCards() {
      const currentScopeAssets = assetsInScope();
      const allRows = data.activities.filter((row) => currentScopeAssets.some((asset) => asset.id === row.assetId));
      const totalBudget = currentScopeAssets.reduce((sum, asset) => sum + asset.budgetAED, 0);
      const plot = scopeData(state.scope);
      const allLabel = state.scope === 'ALL' ? 'All assets' : state.scope === 'MANSIONS' ? 'All mansions' : `All ${plot.label} scopes`;
      const allCount = state.scope === 'ALL' ? `${currentScopeAssets.length} assets` : state.scope === 'MANSIONS' ? '12 assets' : `1 plot · ${plot.units.length} scopes`;
      return `
        <div class="construction-mansion-strip" role="group" aria-label="Filter by construction asset">
          <button type="button" class="construction-mansion-tab construction-all-villas" data-asset="ALL" aria-pressed="${state.asset === 'ALL'}">
            <span class="construction-mansion-name">${allLabel}</span>
            <span class="construction-mansion-count">${allCount} · ${allRows.length.toLocaleString()} schedule rows</span>
            <span class="construction-mansion-cost">${formatAED(totalBudget)}</span>
          </button>
            ${(state.scope.startsWith('PLOT') ? [] : currentScopeAssets).map((asset) => `
            <button type="button" class="construction-mansion-tab" data-asset="${asset.id}" aria-pressed="${state.asset === asset.id}">
              <span class="construction-mansion-name">${escapeHtml(asset.label)}</span>
              <span class="construction-mansion-count">${asset.scheduleLineCount.toLocaleString()} schedule rows · finish ${formatDate(asset.baselineFinish)}</span>
              <span class="construction-mansion-cost">${formatAED(asset.budgetAED)}</span>
            </button>
          `).join('')}
        </div>`;
    }

    function renderBudgetChart() {
      const chartRows = chartAssets();
      const maxBudget = Math.max(1, ...chartRows.map((asset) => asset.budgetAED));
      return `
        <section class="construction-insight-card" aria-labelledby="construction-budget-chart-title">
          <div class="construction-insight-heading">
            <div><p class="construction-kicker">ASSET ROLL-UPS</p><h3 class="construction-insight-title" id="construction-budget-chart-title">Budget by asset</h3></div>
            <span class="construction-insight-unit">AED · source summary rows</span>
          </div>
          <div class="construction-budget-list" role="list">
            ${chartRows.map((asset) => `
              <div class="construction-budget-row" role="listitem">
                <span class="construction-budget-label">${escapeHtml(asset.label.replace('Villa ', 'V'))}</span>
                <span class="construction-budget-track" aria-hidden="true"><span class="construction-budget-fill" style="width:${(asset.budgetAED / maxBudget * 100).toFixed(2)}%"></span></span>
                <strong class="construction-budget-value">${(asset.budgetAED / 1000000).toFixed(2)}M</strong>
              </div>
            `).join('')}
          </div>
          <p class="construction-chart-footnote">Use the selector for exact amounts. Parent WBS budgets overlap with their children and are not additive.</p>
        </section>`;
    }

    function renderTimeline() {
      const chartRows = chartAssets();
      const earliestStart = chartRows.reduce((value, asset) => asset.baselineStart < value ? asset.baselineStart : value, chartRows[0].baselineStart);
      const latestFinish = chartRows.reduce((value, asset) => asset.baselineFinish > value ? asset.baselineFinish : value, chartRows[0].baselineFinish);
      const timelineDays = Math.max(1, daysBetween(earliestStart, latestFinish));
      return `
        <section class="construction-insight-card" aria-labelledby="construction-timeline-title">
          <div class="construction-insight-heading">
            <div><p class="construction-kicker">BASELINE DATES</p><h3 class="construction-insight-title" id="construction-timeline-title">Programme window by asset</h3></div>
            <span class="construction-insight-unit">${formatShortDate(earliestStart)} — ${formatShortDate(latestFinish)}</span>
          </div>
          <div class="construction-timeline-list" role="list">
            ${chartRows.map((asset) => {
              const left = daysBetween(earliestStart, asset.baselineStart) / timelineDays * 100;
              const width = Math.max(0.7, daysBetween(asset.baselineStart, asset.baselineFinish) / timelineDays * 100);
              return `
                <div class="construction-timeline-row" role="listitem">
                  <span class="construction-timeline-label">${escapeHtml(asset.label.replace('Villa ', 'V'))}</span>
                  <div class="construction-timeline-track" role="img" aria-label="${escapeHtml(asset.label)}: ${formatDate(asset.baselineStart)} to ${formatDate(asset.baselineFinish)}">
                    <span class="construction-timeline-bar" style="left:${left.toFixed(2)}%;width:${Math.min(width, 100 - left).toFixed(2)}%"></span>
                  </div>
                  <span class="construction-timeline-date">${formatDate(asset.baselineFinish)}</span>
                </div>`;
            }).join('')}
          </div>
          <div class="construction-timeline-axis" aria-hidden="true">${[earliestStart, '2027-01-01', '2028-01-01', latestFinish].map((date, index, dates) => `<span class="${index === 0 ? 'is-start' : index === dates.length - 1 ? 'is-end' : ''}" style="left:${(daysBetween(earliestStart, date) / timelineDays * 100).toFixed(2)}%">${formatShortDate(date)}</span>`).join('')}</div>
        </section>`;
    }

    function renderFloatSummary() {
      const rows = scopedActivities();
      const bands = [
        { key: 'near', label: 'Low float · ≤60 days' },
        { key: 'watch', label: 'Moderate · 61–180 days' },
        { key: 'comfortable', label: 'Comfortable · >180 days' },
      ];
      const counts = bands.map((band) => ({ ...band, count: rows.filter((row) => floatBand(row.totalFloatDays) === band.key).length }));
      const maxCount = Math.max(1, ...counts.map((band) => band.count));
      return `
        <section class="construction-insight-card construction-float-summary" aria-labelledby="construction-float-title">
          <div class="construction-insight-heading">
            <div><p class="construction-kicker">SCHEDULE HEALTH</p><h3 class="construction-insight-title" id="construction-float-title">Total-float bands</h3></div>
            <span class="construction-insight-unit">${rows.length.toLocaleString()} schedule rows</span>
          </div>
          <div class="construction-float-list">
            ${counts.map((band) => `
              <div class="construction-float-row">
                <span class="construction-float-label"><i class="construction-float-dot ${band.key}" aria-hidden="true"></i>${band.label}</span>
                <span class="construction-float-track" aria-hidden="true"><span class="construction-float-fill ${band.key}" style="width:${(band.count / maxCount * 100).toFixed(2)}%"></span></span>
                <strong class="construction-float-count">${band.count.toLocaleString()}</strong>
              </div>
            `).join('')}
          </div>
          <p class="construction-chart-footnote">Counts include schedule WBS summaries and their child rows from all supplied sources.</p>
        </section>`;
    }

    function renderKeyPackages() {
      const asset = currentAsset();
      if (!asset) {
        return `
          <section class="construction-card" aria-labelledby="construction-package-title">
            <div class="construction-card-head">
              <div><h3 class="construction-card-title" id="construction-package-title">Major work-package summaries</h3><p class="construction-card-subtitle">Select an asset above to inspect its matching WBS roll-up rows.</p></div>
              <span class="construction-insight-unit">Parent rows · non-additive</span>
            </div>
          </section>`;
      }
      const unit = currentUnit();
      const rows = data.activities.filter((row) => row.assetId === asset.id
        && (!unit || row.unitId === unit.id)
        && KEY_WORK_PACKAGES.some((name) => name.toLocaleLowerCase() === row.name.toLocaleLowerCase()));
      return `
        <section class="construction-card" aria-labelledby="construction-package-title">
          <div class="construction-card-head">
            <div><h3 class="construction-card-title" id="construction-package-title">${escapeHtml(unit ? unit.label : asset.label)} · major work-package summaries</h3><p class="construction-card-subtitle">Schedule summary rows as listed in Rev 09; package and child values are not additive.</p></div>
            <span class="construction-insight-unit">${rows.length} WBS rows</span>
          </div>
          <div class="construction-package-grid">
            ${rows.map((row) => `
              <article class="construction-package-row">
                <h4>${escapeHtml(row.name)}${asset.group.startsWith('PLOT') && !unit ? ` · ${escapeHtml(row.unit)}` : ''}</h4>
                <div class="construction-package-dates"><span>Baseline</span><strong>${formatDate(row.baselineStart)} — ${formatDate(row.baselineFinish)}</strong></div>
                <div class="construction-package-stats"><span>${row.durationDays} days</span><span>${formatAED(row.budgetAED)}</span><span class="construction-float-pill ${floatBand(row.totalFloatDays)}">${row.totalFloatDays}d float</span></div>
              </article>
            `).join('') || '<p class="construction-empty">No matching package summary rows in this selection.</p>'}
          </div>
        </section>`;
    }

    function renderUnitFilter() {
      const asset = currentAsset();
      const plot = asset ? scopeData(asset.group) : null;
      if (!asset || !plot) return '';
      return `
        <div class="construction-filter">
          <label for="construction-unit-filter">${escapeHtml(asset.label)} building / shared scope</label>
          <select id="construction-unit-filter">
            <option value="ALL" ${state.unit === 'ALL' ? 'selected' : ''}>All ${escapeHtml(asset.label)} scopes</option>
            ${plot.units.map((unit) => `<option value="${unit.id}" ${state.unit === unit.id ? 'selected' : ''}>${escapeHtml(unit.label)} · ${unit.durationDays} days · ${formatAED(unit.budgetAED)}</option>`).join('')}
          </select>
        </div>`;
    }

    function renderScheduleFilters(advanced = false) {
      const scopeAssets = assetsInScope();
      const plot = scopeData(state.scope);
      const scopeLabel = state.scope === 'ALL' ? `All ${scopeAssets.length} assets` : state.scope === 'MANSIONS' ? 'All 12 mansions' : `All ${plot.label} scopes`;
      return `
        <div class="construction-filters" role="search" aria-label="Filter construction schedule rows">
          <div class="construction-filter"><label for="construction-search">Search activity, asset, or building</label><input id="construction-search" type="search" value="${escapeHtml(state.query)}" placeholder="e.g. MEP, raft, Plot 14" autocomplete="off"></div>
          ${advanced ? '' : `<div class="construction-filter"><label for="construction-asset-filter">Asset</label><select id="construction-asset-filter"><option value="ALL" ${state.asset === 'ALL' ? 'selected' : ''}>${scopeLabel}</option>${(state.scope.startsWith('PLOT') ? [] : scopeAssets).map((asset) => `<option value="${asset.id}" ${state.asset === asset.id ? 'selected' : ''}>${escapeHtml(asset.label)}</option>`).join('')}</select></div>`}
          ${advanced ? '' : renderUnitFilter()}
          <div class="construction-filter"><label for="construction-float-filter">Total-float band</label><select id="construction-float-filter"><option value="all" ${state.float === 'all' ? 'selected' : ''}>All float bands</option><option value="near" ${state.float === 'near' ? 'selected' : ''}>Low · ≤60 days</option><option value="watch" ${state.float === 'watch' ? 'selected' : ''}>Moderate · 61–180 days</option><option value="comfortable" ${state.float === 'comfortable' ? 'selected' : ''}>Comfortable · &gt;180 days</option></select></div>
          <div class="construction-filter construction-reset-filter"><span class="construction-filter-spacer" aria-hidden="true"></span><button type="button" class="construction-action construction-reset-button" data-reset>Reset filters</button></div>
        </div>`;
    }

    function renderActivityTable(rows, advanced = false) {
      const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
      state.page = Math.min(state.page, pages);
      const startIndex = (state.page - 1) * PAGE_SIZE;
      const pageRows = rows.slice(startIndex, startIndex + PAGE_SIZE);
      const visibleStart = rows.length ? startIndex + 1 : 0;
      const visibleEnd = Math.min(startIndex + PAGE_SIZE, rows.length);
      const headers = advanced
        ? '<th scope="col">Scope</th><th scope="col">Asset / building</th><th scope="col">Work package</th><th scope="col">Level / WBS item</th><th scope="col">Original duration</th><th scope="col">BL start</th><th scope="col">BL finish</th><th scope="col">Late start</th><th scope="col">Late finish</th><th scope="col">Budgeted total cost</th><th scope="col">Total float</th><th scope="col">Source</th>'
        : '<th scope="col">Asset</th><th scope="col">Building / scope</th><th scope="col">Activity / WBS row</th><th scope="col">Original duration</th><th scope="col">BL start</th><th scope="col">BL finish</th><th scope="col">Late start</th><th scope="col">Late finish</th><th scope="col">Budgeted total cost</th><th scope="col">Total float</th>';
      const rowsMarkup = pageRows.map((row) => {
        const commonCells = `
          <td class="construction-number">${row.durationDays} days</td>
          <td class="construction-date">${formatDate(row.baselineStart)}</td>
          <td class="construction-date">${formatDate(row.baselineFinish)}</td>
          <td class="construction-date">${formatDate(row.lateStart)}</td>
          <td class="construction-date">${formatDate(row.lateFinish)}</td>
          <td class="construction-cost">${formatAED(row.budgetAED)}</td>
          <td><span class="construction-float-pill ${floatBand(row.totalFloatDays)}">${row.totalFloatDays}d · ${floatLabel(row.totalFloatDays)}</span></td>`;
        const identityCells = advanced
          ? `<td><span class="construction-scope-pill plot">${escapeHtml(tryErrorScopeLabel(row))}</span></td><td>${escapeHtml(tryErrorAssetLabel(row))}</td><td>${escapeHtml(TRY_ERROR_STAGES.find((stage) => stage.id === tryErrorStage(row))?.label || 'General / uncategorized')}</td><td class="construction-activity">${escapeHtml(row.name)}</td>`
          : `<td><span class="construction-scope-pill ${row.group.startsWith('PLOT') ? 'plot' : ''}">${escapeHtml(row.asset)}</span></td><td>${escapeHtml(row.group.startsWith('PLOT') ? row.unit : '—')}</td><td class="construction-activity">${escapeHtml(row.name)}</td>`;
        const sourceCell = advanced ? `<td>${escapeHtml(sourceById.get(row.sourceId)?.title || '')}</td>` : '';
        return `<tr>${identityCells}${commonCells}${sourceCell}</tr>`;
      }).join('');
      return `
        <section class="construction-card" aria-labelledby="construction-register-title">
          <div class="construction-card-head">
              <div><h3 class="construction-card-title" id="construction-register-title">${advanced ? 'Filtered construction activity register' : 'Complete construction schedule register'}</h3><p class="construction-card-subtitle">Baseline and late dates, original duration, budgeted total cost, and total float from all supplied PDFs.</p></div>
              <button type="button" class="construction-action" data-export>Export filtered CSV</button>
          </div>
          ${advanced ? renderScheduleFilters(true) : ''}
          <div class="construction-results-line"><span role="status" aria-live="polite">Showing ${visibleStart.toLocaleString()}–${visibleEnd.toLocaleString()} of ${rows.length.toLocaleString()} matching schedule rows</span><span>25 rows per page · sorted by baseline start</span></div>
          <div class="construction-table-wrap" role="region" aria-label="Construction activity register" tabindex="0">
            <table class="construction-table">
              <caption>Sources: ${escapeHtml(data.sources.map((source) => source.title).join(' · '))} · All costs in AED · WBS parent and child rows are both retained and must not be summed together.</caption>
              <thead><tr>${headers}</tr></thead>
              <tbody>${rowsMarkup || `<tr><td colspan="${advanced ? 12 : 10}" class="construction-empty">No schedule rows match these filters.</td></tr>`}</tbody>
            </table>
          </div>
          <div class="construction-pagination"><span class="construction-page-label">Page ${state.page} of ${pages}</span><div class="construction-page-controls"><button type="button" data-page="prev" ${state.page <= 1 ? 'disabled' : ''} aria-label="Previous page">Previous</button><button type="button" data-page="next" ${state.page >= pages ? 'disabled' : ''} aria-label="Next page">Next</button></div></div>
        </section>`;
    }

    function render() {
      const asset = currentAsset();
      const unit = currentUnit();
      const activities = scopedActivities();
      const analysisRows = enhanced ? analyticsActivities() : activities;
      const rows = filteredActivities();
      const summaryEntities = unit ? [unit] : asset ? [asset] : assetsInScope();
      const summaryStart = summaryEntities.reduce((value, entity) => entity.baselineStart < value ? entity.baselineStart : value, summaryEntities[0].baselineStart);
      const summaryFinish = summaryEntities.reduce((value, entity) => entity.baselineFinish > value ? entity.baselineFinish : value, summaryEntities[0].baselineFinish);
      const summaryBudget = summaryEntities.reduce((sum, entity) => sum + entity.budgetAED, 0);
      const scopeTitle = unit ? unit.label : asset ? asset.label : state.scope === 'ALL' ? `${assets.length} assets` : state.scope === 'MANSIONS' ? '12 mansions' : 'Plot schedule';
      const budgetNote = unit ? `Selected ${unit.label} source summary row` : asset ? asset.group === 'PLOT14' ? 'Sum of Plot 14 programme rows from both PDFs' : 'Selected asset-level source summary row' : 'Sum of selected asset source roll-ups';
      const countNote = unit ? `Schedule lines for ${unit.label}` : asset ? `Schedule lines for ${asset.label}` : state.scope === 'ALL' ? 'Mansions 02–13 + Plot 16 + Plot 14 (both files)' : state.scope === 'MANSIONS' ? 'Mansions 02–13' : state.scope === 'PLOT16' ? 'Buildings B02, B01 + common basement' : 'Buildings G01, C02, G02, C03, F, C04 + plot-wide and common-basement scopes';
      const dateNote = unit ? `${unit.durationDays}-day source programme duration · ${unit.label}` : asset ? 'Selected asset baseline window' : 'Earliest start → latest finish in this scope';
      const dateValue = `${formatDate(summaryStart)} → ${formatDate(summaryFinish)}`;
      const updateDate = data.sources.map((source) => source.updateDate).sort().at(-1);
      const villaCheck = data.budgetVarianceAED === 0
        ? 'Mansion-level summary rows reconcile with their programme total.'
        : `Mansion-level summary rows differ from their PDF programme total by ${formatAED(Math.abs(data.budgetVarianceAED))}.`;
      const plotChecks = [data.plot16, data.plot14].filter(Boolean).map((plot) => {
        if (plot.sourceReconciliations?.length) {
          return plot.sourceReconciliations.map((source) => source.varianceAED === 0
            ? `${source.sourceTitle} unit summary rows reconcile with its programme total.`
            : `${source.sourceTitle} unit summary rows total ${formatAED(source.unitSummaryTotalAED)} versus its programme row ${formatAED(source.programBudgetAED)} (difference: ${formatAED(Math.abs(source.varianceAED))}).`).join(' ');
        }
        const variance = plot.unitSummaryVarianceAED;
        return variance === 0
          ? `${plot.label} unit summary rows reconcile with the ${plot.label.toLocaleLowerCase()} programme total.`
          : `${plot.label} unit summary rows total ${formatAED(plot.unitSummaryTotalAED)} versus the ${plot.label.toLocaleLowerCase()} programme row ${formatAED(plot.budgetAED)} (difference: ${formatAED(Math.abs(variance))}).`;
      }).join(' ');
      const scopeSubcopy = enhanced
        ? state.tryAssetGroup === 'ALL'
          ? 'Combined view across Mansions 02–13, Plot 16, and both Plot 14 schedule files.'
          : state.tryAssetGroup === 'MANSIONS'
            ? 'Mansion schedule only: Villas 02–13.'
            : state.tryAssetGroup === 'PLOT16'
              ? 'Plot 16 schedule only: Buildings B02 and B01, plus the common basement.'
              : 'Plot 14 schedule only: buildings, plot-wide works, and the common basement.'
        : state.scope === 'ALL'
          ? 'Combined view across Mansions 02–13, Plot 16, and both Plot 14 schedule files.'
          : state.scope === 'MANSIONS'
            ? 'Mansion schedule only: Villas 02–13, with both plot programmes kept separate.'
            : state.scope === 'PLOT16'
              ? 'Plot 16 schedule only: Building B02, Building B01, and the shared podium basement.'
              : 'Plot 14 schedule: Buildings G01, C02, G02, C03, F, and C04, with plot-wide works and the common basement kept separate.';

      root.innerHTML = `
        <header class="construction-heading">
          <div>
            <p class="construction-kicker">${enhanced ? 'KETURAH RESORT PROGRAMME · REV 09 · WBS CONTROLS' : 'KETURAH RESORT · MANSIONS + PLOTS 16 &amp; 14 · REV-09'}</p>
            <h2 class="construction-title">${enhanced ? 'Construction programme dashboard' : 'Mansions, Plot 16 &amp; Plot 14 construction programme'}</h2>
            <p class="construction-copy">${enhanced ? `${scopeSubcopy} Review source budget, baseline windows, matched WBS rows, and total float. Filter by portfolio, building, work package, floor, keywords, or float.` : `${scopeSubcopy} Compare baseline dates, budget roll-ups, total-float bands, and the complete activity register from the selected scope.`}</p>
          </div>
          <span class="construction-batch-pill">PROGRAMME DATE · ${formatDate(updateDate)}</span>
        </header>
        <div class="construction-scope-note"><strong>${enhanced ? 'Source boundary' : 'Scope boundary'}</strong><span>${enhanced ? 'Only source schedule wording is classified. The files contain baseline dates and WBS rows, not actual progress percentages; parent and child lines are both retained.' : 'Combined sources: M02–M13, Plot 16, and both Plot 14 PDFs (G01, C02, G02, C03, F, C04, plot-wide works, and common basement). Plot 14 program totals are summed across the two source files; each file&apos;s unit-summary reconciliation is shown below.'}</span></div>
        ${enhanced ? renderTryErrorFilters() : renderScopeSwitch()}
        ${enhanced ? renderTryErrorMetrics(rows, data) : `<div class="construction-metric-grid" aria-label="Construction programme summary">
          ${metric('Assets in scope', scopeTitle, countNote)}
          ${metric('Source roll-up budget', formatAED(summaryBudget), budgetNote)}
          ${metric('Schedule rows', activities.length.toLocaleString(), countNote)}
          ${metric('Baseline window', dateValue, dateNote)}
        </div>`}
        ${enhanced ? '' : `<div class="construction-source-warning" role="note"><strong>Source reconciliation</strong><span>${escapeHtml(villaCheck)} ${escapeHtml(plotChecks)} These parent-level values are preserved from the PDFs and are not combined with child activity budgets.</span><small>Schedule data date: ${formatDate(updateDate)} · Baseline dates are planned dates, not actual progress.</small></div>`}
        ${enhanced ? renderTryErrorCharts(rows) : `
        <section class="construction-card" aria-labelledby="construction-asset-selector-title">
          <div class="construction-card-head"><div><h3 class="construction-card-title" id="construction-asset-selector-title">Construction asset selector</h3><p class="construction-card-subtitle">Choose the combined portfolio, a source group, or one asset to update every chart and filter together.</p></div><span class="construction-insight-unit">${escapeHtml(asset ? asset.label : state.scope === 'ALL' ? 'Combined portfolio' : state.scope === 'MANSIONS' ? 'Mansions 02–13' : state.scope === 'PLOT16' ? 'Plot 16' : 'Plot 14 · both files')}</span></div>
          ${renderAssetCards()}
          <div class="construction-register-filter-panel" role="group" aria-labelledby="construction-register-filter-title">
            <div class="construction-register-filter-heading"><h3 class="construction-card-title" id="construction-register-filter-title">Schedule register filters</h3><p class="construction-card-subtitle">Narrow the activity register by search, asset, building, or total float.</p></div>
            ${renderScheduleFilters()}
          </div>
        </section>
        <div class="construction-insight-grid">
          ${renderBudgetChart()}
          ${renderTimeline()}
        </div>
        ${renderFloatSummary()}
        <div class="construction-scope-note construction-reading-note"><strong>How to read these values</strong><span>BL = baseline. Original duration is in days. Late dates and total float are reproduced from the programme. WBS parent rows and child rows are both retained; their costs overlap and must not be added as independent line items.</span></div>
        <div class="construction-package-anchor" aria-label="${escapeHtml(asset ? `Selected asset: ${asset.label}` : 'Asset work packages')}">${renderKeyPackages()}</div>`}
        ${enhanced ? '<div class="construction-scope-note try-analytics-note"><strong>About these values</strong><span>Source row labels and schedule values are preserved. Work-package categories are inferred from activity wording; matching costs include overlapping WBS parent and child rows and are not a contract total.</span></div>' : ''}
        ${renderActivityTable(rows, enhanced)}
        <p class="construction-source-footnote">Sources: ${escapeHtml(data.sources.map((source) => `${source.title} · DD ${formatDate(source.updateDate)}`).join(' · '))} · Repeated PDF text and obvious spacing artifacts are normalized for readability; numeric schedule values are unchanged.</p>
      `;

      if (enhanced) {
        root.querySelector('#try-asset-group').addEventListener('change', (event) => {
          state.tryAssetGroup = event.currentTarget.value;
          state.tryAsset = 'ALL';
          state.tryBuildingType = 'ALL';
          state.tryBuilding = 'ALL';
          state.tryFloor = 'ALL';
          state.page = 1;
          render();
        });
        root.querySelector('#try-asset').addEventListener('change', (event) => {
          state.tryAsset = event.currentTarget.value;
          state.tryBuildingType = 'ALL';
          state.tryBuilding = 'ALL';
          state.tryFloor = 'ALL';
          state.page = 1;
          render();
        });
        root.querySelector('#try-building-type').addEventListener('change', (event) => {
          state.tryBuildingType = event.currentTarget.value;
          state.tryBuilding = 'ALL';
          state.tryFloor = 'ALL';
          state.page = 1;
          render();
        });
        root.querySelector('#try-building').addEventListener('change', (event) => {
          state.tryBuilding = event.currentTarget.value;
          state.tryFloor = 'ALL';
          state.page = 1;
          render();
        });
        root.querySelector('#try-stage').addEventListener('change', (event) => {
          state.tryStage = event.currentTarget.value;
          state.page = 1;
          render();
        });
        root.querySelector('#try-floor').addEventListener('change', (event) => {
          state.tryFloor = event.currentTarget.value;
          state.page = 1;
          render();
        });
        root.querySelectorAll('[data-try-select-asset]').forEach((button) => {
          button.addEventListener('click', () => {
            state.tryAsset = button.getAttribute('data-try-select-asset') || 'ALL';
            state.tryBuildingType = 'ALL';
            state.tryBuilding = 'ALL';
            state.tryFloor = 'ALL';
            state.page = 1;
            render();
          });
        });
        root.querySelector('[data-try-reset]').addEventListener('click', () => {
          state.tryAssetGroup = 'ALL';
          state.tryAsset = 'ALL';
          state.tryBuildingType = 'ALL';
          state.tryBuilding = 'ALL';
          state.tryStage = 'ALL';
          state.tryFloor = 'ALL';
          state.page = 1;
          render();
        });
      }
      root.querySelectorAll('[data-scope]').forEach((button) => {
        button.addEventListener('click', () => {
          state.scope = button.getAttribute('data-scope') || 'ALL';
          state.asset = 'ALL';
          state.unit = 'ALL';
          state.tryBuildingType = 'ALL';
          state.tryBuilding = 'ALL';
          state.tryStage = 'ALL';
          state.tryFloor = 'ALL';
          state.page = 1;
          render();
        });
      });
      root.querySelectorAll('[data-asset]').forEach((button) => {
        button.addEventListener('click', () => {
          state.asset = button.getAttribute('data-asset') || 'ALL';
          state.unit = 'ALL';
          state.page = 1;
          render();
        });
      });
      root.querySelector('#construction-search').addEventListener('input', (event) => {
        const selectionStart = event.currentTarget.selectionStart;
        const selectionEnd = event.currentTarget.selectionEnd;
        state.query = event.currentTarget.value;
        state.page = 1;
        render();
        const search = root.querySelector('#construction-search');
        search.focus();
        search.setSelectionRange(selectionStart, selectionEnd);
      });
      const assetFilter = root.querySelector('#construction-asset-filter');
      if (assetFilter) {
        assetFilter.addEventListener('change', (event) => {
          state.asset = event.currentTarget.value;
          state.unit = 'ALL';
          state.page = 1;
          render();
        });
      }
      const unitFilter = root.querySelector('#construction-unit-filter');
      if (unitFilter) {
        unitFilter.addEventListener('change', (event) => {
          state.unit = event.currentTarget.value;
          state.page = 1;
          render();
        });
      }
      root.querySelector('#construction-float-filter').addEventListener('change', (event) => {
        state.float = event.currentTarget.value;
        state.page = 1;
        render();
      });
      root.querySelector('[data-reset]').addEventListener('click', () => {
        state.scope = 'ALL';
        state.asset = 'ALL';
        state.unit = 'ALL';
        state.query = '';
        state.float = 'all';
        state.tryAssetGroup = 'ALL';
        state.tryAsset = 'ALL';
        state.tryBuildingType = 'ALL';
        state.tryBuilding = 'ALL';
        state.tryStage = 'ALL';
        state.tryFloor = 'ALL';
        state.page = 1;
        render();
      });
      root.querySelectorAll('[data-page]').forEach((button) => {
        button.addEventListener('click', () => {
          state.page += button.getAttribute('data-page') === 'next' ? 1 : -1;
          render();
        });
      });
      root.querySelector('[data-export]').addEventListener('click', () => {
        const csvRows = [
          enhanced
            ? ['Scope', 'Asset / building', 'Work package', 'Level / WBS item', 'Original duration (days)', 'BL start', 'BL finish', 'Late start', 'Late finish', 'Budgeted total cost (AED)', 'Total float (days)', 'Source']
            : ['Asset', 'Building / scope', 'Activity / WBS row', 'Original duration (days)', 'BL start', 'BL finish', 'Late start', 'Late finish', 'Budgeted total cost (AED)', 'Total float (days)', 'Source'],
          ...rows.map((row) => enhanced
            ? [tryErrorScopeLabel(row), tryErrorAssetLabel(row), TRY_ERROR_STAGES.find((stage) => stage.id === tryErrorStage(row))?.label || 'General / uncategorized', row.name, row.durationDays, row.baselineStart, row.baselineFinish, row.lateStart, row.lateFinish, row.budgetAED, row.totalFloatDays, sourceById.get(row.sourceId)?.title || '']
            : [row.asset, row.group.startsWith('PLOT') ? row.unit : '', row.name, row.durationDays, row.baselineStart, row.baselineFinish, row.lateStart, row.lateFinish, row.budgetAED, row.totalFloatDays, sourceById.get(row.sourceId)?.title || '']),
        ];
        const csv = '\uFEFF' + csvRows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `keturah-construction-${state.scope.toLocaleLowerCase()}-${state.asset === 'ALL' ? 'all-assets' : state.asset}.csv`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      });
    }

    render();
  }

  window.initConstructionTab = async function initConstructionTab(rootId = 'constructionTabRoot', options = {}) {
    const root = document.getElementById(rootId);
    if (!root || root.dataset.loading === 'true' || root.dataset.loaded === 'true') return;
    root.dataset.loading = 'true';
    root.innerHTML = '<div class="construction-loading" role="status">Loading the combined construction schedules…</div>';
    try {
      const data = await getDataset();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (!root.isConnected) return;
      root.dataset.loading = 'false';
      root.dataset.loaded = 'true';
      if (options.wbsExplorer) {
        if (typeof window.renderConstructionTryErrorDashboard !== 'function') {
          throw new Error('Construction WBS renderer is unavailable.');
        }
        window.renderConstructionTryErrorDashboard(root, data, options);
      } else {
        renderDashboard(root, data, options);
      }
    } catch (error) {
      root.dataset.loading = 'false';
      root.innerHTML = '<div class="construction-empty"><strong>Construction schedules could not be loaded.</strong><p>Refresh this tab to retry the source data.</p><button type="button" class="construction-action construction-retry" data-retry>Retry loading</button></div>';
      root.querySelector('[data-retry]').addEventListener('click', () => {
        delete root.dataset.loaded;
        window.initConstructionTab(rootId, options);
      });
      console.error('[v0] Construction schedule load failed:', error);
    }
  };
})();
