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

  function getDataset() {
    if (!datasetPromise) {
      datasetPromise = fetch(DATA_URL)
        .then((response) => {
          if (!response.ok) throw new Error(`Schedule data request failed (${response.status})`);
          return response.json();
        })
        .catch((error) => {
          datasetPromise = null;
          throw error;
        });
    }
    return datasetPromise;
  }

  function renderDashboard(root, data) {
    const state = { scope: 'ALL', asset: 'ALL', unit: 'ALL', query: '', float: 'all', page: 1 };
    const assets = data.assets;
    const assetById = new Map(assets.map((asset) => [asset.id, asset]));
    const plotAssetsByGroup = new Map(assets.filter((asset) => asset.group.startsWith('PLOT')).map((asset) => [asset.group, asset]));
    const sourceById = new Map(data.sources.map((source) => [source.id, source]));

    function scopeData(group) {
      return group?.startsWith('PLOT') ? data[group.toLocaleLowerCase()] || null : null;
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
      return scopedActivities().filter((row) => {
        if (state.float !== 'all' && floatBand(row.totalFloatDays) !== state.float) return false;
        if (query && !`${row.name} ${row.asset} ${row.unit} ${row.baselineStart} ${row.baselineFinish} ${row.lateStart} ${row.lateFinish}`.toLocaleLowerCase().includes(query)) return false;
        return true;
      }).sort((left, right) => left.baselineStart.localeCompare(right.baselineStart) || left.asset.localeCompare(right.asset) || left.name.localeCompare(right.name));
    }

    function metric(label, value, note) {
      return `<article class="construction-metric"><span class="construction-metric-label">${escapeHtml(label)}</span><strong class="construction-metric-value">${escapeHtml(value)}</strong><span class="construction-metric-note">${escapeHtml(note)}</span></article>`;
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

    function renderActivityTable(rows) {
      const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
      state.page = Math.min(state.page, pages);
      const startIndex = (state.page - 1) * PAGE_SIZE;
      const pageRows = rows.slice(startIndex, startIndex + PAGE_SIZE);
      const visibleStart = rows.length ? startIndex + 1 : 0;
      const visibleEnd = Math.min(startIndex + PAGE_SIZE, rows.length);
      const scopeAssets = assetsInScope();
      const plot = scopeData(state.scope);
      const scopeLabel = state.scope === 'ALL' ? `All ${scopeAssets.length} assets` : state.scope === 'MANSIONS' ? 'All 12 mansions' : `All ${plot.label} scopes`;
      return `
        <section class="construction-card" aria-labelledby="construction-register-title">
          <div class="construction-card-head">
              <div><h3 class="construction-card-title" id="construction-register-title">Complete construction schedule register</h3><p class="construction-card-subtitle">Baseline and late dates, original duration, budgeted total cost, and total float from all supplied PDFs.</p></div>
            <button type="button" class="construction-action" data-export>Export filtered CSV</button>
          </div>
          <div class="construction-filters" role="search" aria-label="Filter construction schedule rows">
            <div class="construction-filter"><label for="construction-search">Search activity, asset, or building</label><input id="construction-search" type="search" value="${escapeHtml(state.query)}" placeholder="e.g. MEP, raft, Plot 14" autocomplete="off"></div>
            <div class="construction-filter"><label for="construction-asset-filter">Asset</label><select id="construction-asset-filter"><option value="ALL" ${state.asset === 'ALL' ? 'selected' : ''}>${scopeLabel}</option>${(state.scope.startsWith('PLOT') ? [] : scopeAssets).map((asset) => `<option value="${asset.id}" ${state.asset === asset.id ? 'selected' : ''}>${escapeHtml(asset.label)}</option>`).join('')}</select></div>
            ${renderUnitFilter()}
            <div class="construction-filter"><label for="construction-float-filter">Total-float band</label><select id="construction-float-filter"><option value="all" ${state.float === 'all' ? 'selected' : ''}>All float bands</option><option value="near" ${state.float === 'near' ? 'selected' : ''}>Low · ≤60 days</option><option value="watch" ${state.float === 'watch' ? 'selected' : ''}>Moderate · 61–180 days</option><option value="comfortable" ${state.float === 'comfortable' ? 'selected' : ''}>Comfortable · &gt;180 days</option></select></div>
            <div class="construction-filter construction-reset-filter"><span class="construction-filter-spacer" aria-hidden="true"></span><button type="button" class="construction-action construction-reset-button" data-reset>Reset filters</button></div>
          </div>
          <div class="construction-results-line"><span role="status" aria-live="polite">Showing ${visibleStart.toLocaleString()}–${visibleEnd.toLocaleString()} of ${rows.length.toLocaleString()} matching schedule rows</span><span>25 rows per page · sorted by baseline start</span></div>
          <div class="construction-table-wrap" role="region" aria-label="Construction activity register" tabindex="0">
            <table class="construction-table">
              <caption>Sources: ${escapeHtml(data.sources.map((source) => source.title).join(' · '))} · All costs in AED · WBS parent and child rows are both retained and must not be summed together.</caption>
              <thead><tr><th scope="col">Asset</th><th scope="col">Building / scope</th><th scope="col">Activity / WBS row</th><th scope="col">Original duration</th><th scope="col">BL start</th><th scope="col">BL finish</th><th scope="col">Late start</th><th scope="col">Late finish</th><th scope="col">Budgeted total cost</th><th scope="col">Total float</th></tr></thead>
              <tbody>${pageRows.length ? pageRows.map((row) => `
                <tr>
                  <td><span class="construction-scope-pill ${row.group.startsWith('PLOT') ? 'plot' : ''}">${escapeHtml(row.asset)}</span></td>
                  <td>${escapeHtml(row.group.startsWith('PLOT') ? row.unit : '—')}</td>
                  <td class="construction-activity">${escapeHtml(row.name)}</td>
                  <td class="construction-number">${row.durationDays} days</td>
                  <td class="construction-date">${formatDate(row.baselineStart)}</td>
                  <td class="construction-date">${formatDate(row.baselineFinish)}</td>
                  <td class="construction-date">${formatDate(row.lateStart)}</td>
                  <td class="construction-date">${formatDate(row.lateFinish)}</td>
                  <td class="construction-cost">${formatAED(row.budgetAED)}</td>
                  <td><span class="construction-float-pill ${floatBand(row.totalFloatDays)}">${row.totalFloatDays}d · ${floatLabel(row.totalFloatDays)}</span></td>
                </tr>`).join('') : '<tr><td colspan="10" class="construction-empty">No schedule rows match these filters.</td></tr>'}</tbody>
            </table>
          </div>
          <div class="construction-pagination"><span class="construction-page-label">Page ${state.page} of ${pages}</span><div class="construction-page-controls"><button type="button" data-page="prev" ${state.page <= 1 ? 'disabled' : ''} aria-label="Previous page">Previous</button><button type="button" data-page="next" ${state.page >= pages ? 'disabled' : ''} aria-label="Next page">Next</button></div></div>
        </section>`;
    }

    function render() {
      const asset = currentAsset();
      const unit = currentUnit();
      const activities = scopedActivities();
      const rows = filteredActivities();
      const summaryEntities = unit ? [unit] : asset ? [asset] : assetsInScope();
      const summaryStart = summaryEntities.reduce((value, entity) => entity.baselineStart < value ? entity.baselineStart : value, summaryEntities[0].baselineStart);
      const summaryFinish = summaryEntities.reduce((value, entity) => entity.baselineFinish > value ? entity.baselineFinish : value, summaryEntities[0].baselineFinish);
      const summaryBudget = summaryEntities.reduce((sum, entity) => sum + entity.budgetAED, 0);
      const scopeTitle = unit ? unit.label : asset ? asset.label : state.scope === 'ALL' ? `${assets.length} assets` : state.scope === 'MANSIONS' ? '12 mansions' : 'Plot schedule';
      const budgetNote = unit ? `Selected ${unit.label} source summary row` : asset ? asset.group === 'PLOT14' ? 'Sum of Plot 14 programme rows from both PDFs' : 'Selected asset-level source summary row' : 'Sum of selected asset source roll-ups';
      const countNote = unit ? `Schedule lines for ${unit.label}` : asset ? `Schedule lines for ${asset.label}` : state.scope === 'ALL' ? 'Mansions 02–13 + Plot 16 + Plot 14 (both files)' : state.scope === 'MANSIONS' ? 'Mansions 02–13' : state.scope === 'PLOT16' ? 'Buildings B02, B01 + common basement' : 'Buildings G01, C02, G02, C03, C04 + excavation and common basement';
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
      const scopeSubcopy = state.scope === 'ALL'
        ? 'Combined view across Mansions 02–13, Plot 16, and both Plot 14 schedule files.'
        : state.scope === 'MANSIONS'
          ? 'Mansion schedule only: Villas 02–13, with both plot programmes kept separate.'
          : state.scope === 'PLOT16'
            ? 'Plot 16 schedule only: Building B02, Building B01, and the shared podium basement.'
            : 'Plot 14 schedule: Buildings G01, C02, G02, C03, C04, plus plot-wide excavation and the common basement.';

      root.innerHTML = `
        <header class="construction-heading">
          <div>
            <p class="construction-kicker">KETURAH RESORT · MANSIONS + PLOTS 16 &amp; 14 · REV-09</p>
            <h2 class="construction-title">Mansions, Plot 16 &amp; Plot 14 construction programme</h2>
            <p class="construction-copy">${scopeSubcopy} Compare baseline dates, budget roll-ups, total-float bands, and the complete activity register from the selected scope.</p>
          </div>
          <span class="construction-batch-pill">PROGRAMME DATE · ${formatDate(updateDate)}</span>
        </header>
        <div class="construction-scope-note"><strong>Scope boundary</strong><span>Combined sources: M02–M13, Plot 16, and both Plot 14 PDFs (G01, C02, G02, C03, C04, plot-wide excavation, and common basement). Plot 14 program totals are summed across the two source files; each file&apos;s unit-summary reconciliation is shown below.</span></div>
        ${renderScopeSwitch()}
        <div class="construction-metric-grid" aria-label="Construction programme summary">
          ${metric('Assets in scope', scopeTitle, countNote)}
          ${metric('Source roll-up budget', formatAED(summaryBudget), budgetNote)}
          ${metric('Schedule rows', activities.length.toLocaleString(), countNote)}
          ${metric('Baseline window', dateValue, dateNote)}
        </div>
        <div class="construction-source-warning" role="note"><strong>Source reconciliation</strong><span>${escapeHtml(villaCheck)} ${escapeHtml(plotChecks)} These parent-level values are preserved from the PDFs and are not combined with child activity budgets.</span><small>Schedule data date: ${formatDate(updateDate)} · Baseline dates are planned dates, not actual progress.</small></div>
        <section class="construction-card" aria-labelledby="construction-asset-selector-title">
          <div class="construction-card-head"><div><h3 class="construction-card-title" id="construction-asset-selector-title">Construction asset selector</h3><p class="construction-card-subtitle">Choose the combined portfolio, a source group, or one asset to update every chart and filter together.</p></div><span class="construction-insight-unit">${escapeHtml(asset ? asset.label : state.scope === 'ALL' ? 'Combined portfolio' : state.scope === 'MANSIONS' ? 'Mansions 02–13' : state.scope === 'PLOT16' ? 'Plot 16' : 'Plot 14 · both files')}</span></div>
          ${renderAssetCards()}
        </section>
        <div class="construction-insight-grid">
          ${renderBudgetChart()}
          ${renderTimeline()}
        </div>
        ${renderFloatSummary()}
        <div class="construction-scope-note construction-reading-note"><strong>How to read these values</strong><span>BL = baseline. Original duration is in days. Late dates and total float are reproduced from the programme. WBS parent rows and child rows are both retained; their costs overlap and must not be added as independent line items.</span></div>
        <div class="construction-package-anchor" aria-label="${escapeHtml(asset ? `Selected asset: ${asset.label}` : 'Asset work packages')}">${renderKeyPackages()}</div>
        ${renderActivityTable(rows)}
        <p class="construction-source-footnote">Sources: ${escapeHtml(data.sources.map((source) => `${source.title} · DD ${formatDate(source.updateDate)}`).join(' · '))} · Repeated PDF text and obvious spacing artifacts are normalized for readability; numeric schedule values are unchanged.</p>
      `;

      root.querySelectorAll('[data-scope]').forEach((button) => {
        button.addEventListener('click', () => {
          state.scope = button.getAttribute('data-scope') || 'ALL';
          state.asset = 'ALL';
          state.unit = 'ALL';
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
      root.querySelector('#construction-asset-filter').addEventListener('change', (event) => {
        state.asset = event.currentTarget.value;
        state.unit = 'ALL';
        state.page = 1;
        render();
      });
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
          ['Asset', 'Building / scope', 'Activity / WBS row', 'Original duration (days)', 'BL start', 'BL finish', 'Late start', 'Late finish', 'Budgeted total cost (AED)', 'Total float (days)', 'Source'],
          ...rows.map((row) => [row.asset, row.group.startsWith('PLOT') ? row.unit : '', row.name, row.durationDays, row.baselineStart, row.baselineFinish, row.lateStart, row.lateFinish, row.budgetAED, row.totalFloatDays, sourceById.get(row.sourceId)?.title || '']),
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

  window.initConstructionTab = async function initConstructionTab(rootId = 'constructionTabRoot') {
    const root = document.getElementById(rootId);
    if (!root || root.dataset.loading === 'true' || root.dataset.loaded === 'true') return;
    root.dataset.loading = 'true';
    root.innerHTML = '<div class="construction-loading" role="status">Loading the combined construction schedules…</div>';
    try {
      const data = await getDataset();
      if (!root.isConnected) return;
      root.dataset.loading = 'false';
      root.dataset.loaded = 'true';
      renderDashboard(root, data);
    } catch (error) {
      root.dataset.loading = 'false';
      root.innerHTML = '<div class="construction-empty"><strong>Construction schedules could not be loaded.</strong><p>Refresh this tab to retry the source data.</p><button type="button" class="construction-action construction-retry" data-retry>Retry loading</button></div>';
      root.querySelector('[data-retry]').addEventListener('click', () => {
        delete root.dataset.loaded;
        window.initConstructionTab(rootId);
      });
      console.error('[v0] Construction schedule load failed:', error);
    }
  };
})();
