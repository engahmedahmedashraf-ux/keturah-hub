const numberFormat = new Intl.NumberFormat('en-US');
function formatNumber(value) {
  return numberFormat.format(value || 0);
}

function activityArea(activity) {
  if (activity.group === 'MANSIONS' && Number.isInteger(activity.mansionNumber)) {
    return `Mansion ${String(activity.mansionNumber).padStart(2, '0')}`;
  }
  if (activity.group === 'PLOT14') return 'Plot 14';
  if (activity.group === 'PLOT16') return 'Plot 16';
  return '';
}

function baselineWindow(activity, asOf) {
  return Boolean(activity.baselineStart && activity.baselineFinish)
    && activity.baselineStart <= asOf
    && activity.baselineFinish >= asOf;
}

function getMetrics(activities, asOf) {
  const active = activities.filter((activity) => baselineWindow(activity, asOf));
  const hasFloatValue = (activity) => activity.totalFloatDays !== null
    && activity.totalFloatDays !== undefined
    && activity.totalFloatDays !== ''
    && Number.isFinite(Number(activity.totalFloatDays));
  const lowFloat = active.filter((activity) => hasFloatValue(activity) && Number(activity.totalFloatDays) <= 60);
  return {
    t: activities.length,
    ur: active.length,
    od: lowFloat.length,
    hr: lowFloat.filter((activity) => Number(activity.totalFloatDays) <= 30).length,
  };
}

function matchesFilter(metrics, filter) {
  if (filter === 'low-float') return metrics.od > 0;
  if (filter === 'high-risk') return metrics.hr > 0;
  return true;
}

export async function mountProgressVisualization(root) {
  if (!root || root.dataset.sceneMounted === 'true') return;
  root.dataset.sceneMounted = 'true';

  const visualization = root.closest('.progress-visualization') || root;
  const stage = root.querySelector('[data-progress-stage]');
  const status = root.querySelector('[data-progress-status]');
  const dateInput = visualization.querySelector('[data-progress-date]');
  const areasHost = root.querySelector('[data-progress-areas]');
  const areaSearch = root.querySelector('[data-progress-search]');
  const filterHost = visualization.querySelector('[data-progress-filters]');
  const summaryArea = root.querySelector('[data-progress-area]');
  const summaryTotal = root.querySelector('[data-progress-total]');
  const summaryWindow = root.querySelector('[data-progress-window]');
  const summaryLowFloat = root.querySelector('[data-progress-low-float]');
  const summaryShare = root.querySelector('[data-progress-share]');
  const distribution = root.querySelector('[data-progress-distribution]');
  const controls = root.querySelector('.ov3-ctl');
  const assetLayout = visualization.querySelector('[data-progress-asset-layout]');
  const assetDialog = visualization.querySelector('[data-progress-asset-dialog]');
  const assetDialogTitle = assetDialog?.querySelector('[data-progress-asset-title]');
  const assetDialogLabel = assetDialog?.querySelector('[data-progress-asset-label]');
  const assetDialogScope = assetDialog?.querySelector('[data-progress-asset-scope]');
  const assetDialogNote = assetDialog?.querySelector('.progress-asset-schedule-note');
  const assetDialogRows = assetDialog?.querySelector('[data-progress-asset-rows]');
  const workScopeDialog = visualization.querySelector('[data-progress-scope-dialog]');
  const workScopeAsset = workScopeDialog?.querySelector('[data-progress-scope-asset]');
  const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC',
  });
  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return '—';
    const parts = Object.fromEntries(dateFormatter.formatToParts(date).map(({ type, value: partValue }) => [type, partValue]));
    return `${parts.day}-${parts.month}-${parts.year}`;
  };
  const actualFinish = (activity) => activity.actualFinish || '';
  const isUnmappedPlotAsset = (assetId) => assetId === 'plot-14'
    || assetId === 'plot-16'
    || String(assetId || '').startsWith('plot14-')
    || String(assetId || '').startsWith('plot16-');
  const mansionCastingStages = [
    { key: 'RF', label: 'RF' },
    { key: '2F', label: '2F' },
    { key: '1F', label: '1F' },
    { key: 'GF', label: 'GF' },
    { key: 'RAFT', label: 'Raft' },
  ];
  const plot14CastingStages = [
    { key: 'ROOF', label: 'Roof & Top Roof' },
    ...['7F', '6F', '5F', '4F', '3F', '2F', '1F'].map((label) => ({ key: label, label })),
    { key: 'GF', label: 'GF' },
    { key: 'RAFT', label: 'Raft' },
  ];
  const plot16CastingStages = [
    { key: 'TRF', label: 'TRF' },
    { key: 'ROOF', label: 'RF' },
    ...['7F', '6F', '5F', '4F', '3F', '2F', '1F'].map((label) => ({ key: label, label })),
    { key: 'GF', label: 'GF' },
    { key: 'B1', label: 'B1' },
    { key: 'RAFT', label: 'Raft' },
  ];
  const castingStagesForAsset = (assetId) => {
    if (/^mansion-(?:0[2-9]|1[0-3])$/.test(String(assetId || ''))) return mansionCastingStages;
    if (String(assetId || '').startsWith('plot14-')) return plot14CastingStages;
    if (String(assetId || '').startsWith('plot16-')) return plot16CastingStages;
    return null;
  };
  const targetFinish = (activity) => activity.isCastingStage
    ? activity.baselineFinish || ''
    : activity.lateFinish || activity.baselineFinish || '';
  const delayInDays = (activity) => {
    const target = activity.targetFinishDate || '';
    const actual = actualFinish(activity);
    if (!target || !actual) return null;
    const targetTime = Date.parse(`${target}T00:00:00Z`);
    const actualTime = Date.parse(`${actual}T00:00:00Z`);
    if (!Number.isFinite(targetTime) || !Number.isFinite(actualTime)) return null;
    return Math.round((targetTime - actualTime) / 86400000);
  };
  const formatDelay = (activity) => {
    const days = delayInDays(activity);
    if (days === null) return '';
    if (days === 0) return 'On time';
    return `${Math.abs(days)} days ${days > 0 ? 'early' : 'late'}`;
  };
  const floorActivityPattern = /\b(?:floor|level|roof|basement|raft|slab)\b/i;
  const normalizeAssetCode = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const assetCodeAliases = new Map([
    ['b01', 'plot16-b01'],
    ['b02', 'plot16-b02'],
    ['b015877', 'plot16-b01'],
    ['b015878', 'plot16-b02'],
    ['b025877', 'plot16-b01'],
    ['b025878', 'plot16-b02'],
  ]);
  const normalizePlot14BuildingF = (data) => {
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
    const units = plot.units.map((unit) => unit.id === c03.id
      ? { ...unit, scheduleLineCount: activities.filter((row) => row.group === 'PLOT14' && row.unitId === c03.id).length }
      : unit);
    const c04Index = units.findIndex((unit) => unit.id === 'plot14-c04');
    units.splice(c04Index < 0 ? units.length : c04Index, 0, buildingF);

    return { ...data, plot14: { ...plot, units }, activities };
  };

  if (!stage) {
    root.dataset.sceneMounted = 'false';
    if (status) status.textContent = 'The Progress view is missing its 3D stage.';
    return;
  }

  try {
    if (!window.KTR3D?.init) throw new Error('The 3D model script did not load.');

    if (status) status.textContent = 'Loading the REV-09 schedule…';
    const scheduleUrl = new URL('./construction-data.json', import.meta.url);
    const scheduleController = new AbortController();
    const scheduleTimeout = window.setTimeout(() => scheduleController.abort(), 10000);
    let response;
    try {
      response = await fetch(scheduleUrl, { signal: scheduleController.signal });
    } finally {
      window.clearTimeout(scheduleTimeout);
    }
    if (!response.ok) throw new Error(`REV-09 schedule request failed (HTTP ${response.status}).`);

    let source;
    try {
      source = await response.json();
    } catch {
      throw new Error('The REV-09 schedule file is not valid JSON.');
    }
    if (!source || typeof source !== 'object') {
      throw new Error('The REV-09 schedule response is empty or malformed.');
    }
    if (!/\brev(?:ision)?[\s-]*0?9\b/i.test(source.source?.title || '')) {
      throw new Error('The loaded schedule is not labeled REV-09.');
    }
    if (!Array.isArray(source.activities) || source.activities.length === 0) {
      throw new Error('The REV-09 schedule contains no activities.');
    }
    source = normalizePlot14BuildingF(source);

    const approvedBaselineResponse = await fetch(new URL('./approved-baseline-concrete-finishes.json', import.meta.url));
    if (!approvedBaselineResponse.ok) {
      throw new Error(`Approved Baseline finish dates request failed (HTTP ${approvedBaselineResponse.status}).`);
    }
    let approvedBaseline;
    try {
      approvedBaseline = await approvedBaselineResponse.json();
    } catch {
      throw new Error('The Approved Baseline finish dates file is not valid JSON.');
    }
    const baselineFinishesByAsset = approvedBaseline?.finishesByAsset;
    if (!baselineFinishesByAsset || typeof baselineFinishesByAsset !== 'object') {
      throw new Error('The Approved Baseline file contains no baseline finish dates.');
    }

    const targetFinishesResponse = await fetch(new URL('./target-finish-dates.json', import.meta.url));
    if (!targetFinishesResponse.ok) {
      throw new Error(`Target finish dates request failed (HTTP ${targetFinishesResponse.status}).`);
    }
    let targetFinishData;
    try {
      targetFinishData = await targetFinishesResponse.json();
    } catch {
      throw new Error('The target finish dates file is not valid JSON.');
    }
    const targetFinishesByAsset = targetFinishData?.targetFinishesByAsset;
    if (!targetFinishesByAsset || typeof targetFinishesByAsset !== 'object') {
      throw new Error('The target finish dates file contains no asset dates.');
    }

    const actualForecastResponse = await fetch(new URL('./actual-forecast-dates.json', import.meta.url));
    if (!actualForecastResponse.ok) {
      throw new Error(`Actual / Forecast dates request failed (HTTP ${actualForecastResponse.status}).`);
    }
    let actualForecastData;
    try {
      actualForecastData = await actualForecastResponse.json();
    } catch {
      throw new Error('The Actual / Forecast dates file is not valid JSON.');
    }
    const actualForecastByAsset = actualForecastData?.milestonesByAsset;
    if (!actualForecastByAsset || typeof actualForecastByAsset !== 'object') {
      throw new Error('The Actual / Forecast dates file contains no asset dates.');
    }

    const activities = source.activities;
    const byArea = new Map();
    const unplaced = [];
    activities.forEach((activity) => {
      const area = activityArea(activity);
      if (!area) {
        unplaced.push(activity);
        return;
      }
      if (!byArea.has(area)) byArea.set(area, []);
      byArea.get(area).push(activity);
    });

  let viewer = null;
  let modelAreas = Array.from(byArea.keys());
  let selectedArea = 'all';
  let activeFilter = 'all';
  let pendingAssetSelection = null;
  const allRows = activities;

    const asOfValue = () => dateInput?.value || new Date().toISOString().slice(0, 10);
    const selectedRows = () => {
      if (selectedArea === 'all') return allRows;
      if (selectedArea === 'Shared and enabling works') return unplaced;
      return byArea.get(selectedArea) || [];
    };
    const rowsForArea = (area) => {
      if (area === 'all') return allRows;
      if (area === 'Shared and enabling works') return unplaced;
      return byArea.get(area) || [];
    };

    function assetDetailsFor(assetLabel, fallbackArea) {
      const code = normalizeAssetCode(assetLabel);
      const mansionMeta = source.assets?.find((asset) => {
        const number = String(asset.number);
        const paddedNumber = number.padStart(2, '0');
        const aliases = [`m${number}`, `m${paddedNumber}`, `mansion${number}`, `mansion${paddedNumber}`];
        return aliases.some((alias) => code === alias || code.startsWith(alias));
      });
      if (mansionMeta) {
        const mansionNumber = Number(mansionMeta.number);
        const area = `Mansion ${String(mansionNumber).padStart(2, '0')}`;
        return {
          title: area,
          label: mansionMeta.label || area,
          meta: mansionMeta,
        };
      }

      const units = [
        ...(source.plot14?.units || []).map((unit) => ({ unit, group: 'PLOT14' })),
        ...(source.plot16?.units || []).map((unit) => ({ unit, group: 'PLOT16' })),
      ];
      const aliasedUnitId = assetCodeAliases.get(code);
      const matchingUnit = units.find(({ unit }) => {
        const unitCode = normalizeAssetCode(unit.id).replace(/^plot(?:14|16)/, '');
        return unit.id === aliasedUnitId
          || code === unitCode
          || code === `building${unitCode}`
          || code.startsWith(unitCode)
          || code.endsWith(unitCode);
      });
      if (matchingUnit) {
        const { unit, group } = matchingUnit;
        return {
          title: unit.label || unit.name || 'Building',
          label: group === 'PLOT16' ? 'Plot 16' : 'Plot 14',
          meta: unit,
        };
      }

      const area = fallbackArea || assetLabel;
      const meta = area === 'Plot 16' ? source.plot16 : area === 'Plot 14' ? source.plot14 : null;
      return { title: assetLabel || area, label: area || '', meta };
    }

    const isBlockWorkActivity = (activity) => /\bblock[\s-]*works?\b|\bmasonry\b/i.test(
      `${activity?.name || ''} ${activity?.description || ''}`,
    );

    function assetScheduleRows(details) {
      const meta = details.meta;
      const assetId = meta?.id;
      const assetActivities = activities.filter((activity) => (
        (assetId && (activity.assetId === assetId || activity.unitId === assetId))
        || (Number.isInteger(meta?.number) && activity.mansionNumber === meta.number)
      ));
      const castingStages = castingStagesForAsset(assetId);
      if (castingStages) {
        const approvedFinishes = baselineFinishesByAsset[assetId] || {};
        const targetFinishes = targetFinishesByAsset[assetId] || {};
        const suppliedMilestones = actualForecastByAsset[assetId];
        if (Array.isArray(suppliedMilestones)) {
          const stageByKey = new Map(castingStages.map((stage) => [stage.key, stage]));
          const rows = suppliedMilestones.flatMap((milestone) => {
            const castingStage = stageByKey.get(milestone.stageKey);
            const baselineFinish = castingStage ? approvedFinishes[castingStage.key] || '' : '';
            const isPlot16B1OrB2 = assetId === 'plot16-b01' || assetId === 'plot16-b02';
            if (isPlot16B1OrB2 && (!baselineFinish || !milestone.actualFinish)) return [];
            const targetFinishDate = castingStage ? targetFinishes[castingStage.key] || '' : '';
            return [{
              name: milestone.name,
              baselineFinish,
              targetFinishDate,
              actualFinish: milestone.actualFinish || '',
              castingStage: castingStage?.key,
              isCastingStage: Boolean(castingStage),
            }];
          });
          return { rows, activities: assetActivities };
        }
        const rows = castingStages.map((castingStage) => {
          const baselineFinish = approvedFinishes[castingStage.key] || '';
          const targetFinishDate = targetFinishes[castingStage.key] || '';
          return { name: castingStage.label, baselineFinish, targetFinishDate, castingStage: castingStage.key, isCastingStage: true };
        });
        return { rows, activities: assetActivities };
      }
      if (isUnmappedPlotAsset(assetId)) return { rows: [], activities: assetActivities };

      const floorActivities = assetActivities.filter((activity) => floorActivityPattern.test(activity.name || ''));
      const milestones = (floorActivities.length ? floorActivities : assetActivities)
        .sort((left, right) => targetFinish(left, details, assetActivities).localeCompare(targetFinish(right, details, assetActivities)));
      const overallFinish = meta && (meta.lateFinish || meta.baselineFinish)
        ? [{ ...meta, name: 'Overall asset finish', isOverall: true }]
        : [];
      return { rows: [...overallFinish, ...milestones], activities: assetActivities };
    }

    function renderAssetDetails(assetLabel, fallbackArea, workScope = 'concrete') {
      if (!assetDialog || !assetDialogTitle) return;
      const details = assetDetailsFor(assetLabel, fallbackArea);
      const schedule = assetScheduleRows(details);
      const scheduledBlockRows = schedule.rows.filter(isBlockWorkActivity);
      const rows = workScope === 'block'
        ? (scheduledBlockRows.length ? scheduledBlockRows : schedule.activities.filter(isBlockWorkActivity))
        : schedule.rows.filter((activity) => !isBlockWorkActivity(activity));
      assetDialogTitle.textContent = details.title;
      if (assetDialogLabel) assetDialogLabel.textContent = details.label;
      if (assetDialogScope) assetDialogScope.textContent = workScope === 'block' ? 'Block Works' : 'Concrete Works';
      if (assetDialogNote) {
        assetDialogNote.textContent = workScope === 'block'
          ? 'Showing the available block-work schedule entries for this asset.'
          : 'Baseline finish dates are sourced from Approved Baseline.';
      }

      if (assetDialogRows) {
        const fragment = document.createDocumentFragment();
        rows.forEach((activity) => {
          const row = document.createElement('tr');
          if (activity.isOverall) row.classList.add('is-summary');

          const milestone = document.createElement('th');
          milestone.scope = 'row';
          milestone.textContent = activity.name || 'Scheduled activity';

          const baseline = document.createElement('td');
          const baselineDate = targetFinish(activity, details, schedule.activities);
          baseline.textContent = baselineDate ? formatDate(baselineDate) : '';

          const target = document.createElement('td');
          target.textContent = activity.targetFinishDate ? formatDate(activity.targetFinishDate) : '';

          const actual = document.createElement('td');
          const actualDate = actualFinish(activity);
          actual.textContent = actualDate ? formatDate(actualDate) : '';

          const delay = document.createElement('td');
          const days = delayInDays(activity);
          delay.textContent = formatDelay(activity);
          if (days !== null) delay.dataset.delay = days > 0 ? 'early' : days < 0 ? 'late' : 'on-time';

          row.append(milestone, baseline, target, actual, delay);
          fragment.append(row);
        });

        if (!rows.length) {
          const row = document.createElement('tr');
          const message = document.createElement('td');
          message.colSpan = 5;
          message.textContent = workScope === 'block'
            ? `No block-work schedule entries are available for ${details.title}.`
            : 'No baseline or target finish dates are available for this asset.';
          row.append(message);
          fragment.append(row);
        }
        assetDialogRows.replaceChildren(fragment);
      }

      assetLayout?.classList.add('has-asset');
      if (!assetDialog.open) assetDialog.show();
      assetDialog.querySelector('[data-progress-asset-close]')?.focus({ preventScroll: true });
    }

    function requestAssetWorkScope(assetLabel, fallbackArea) {
      if (!workScopeDialog) {
        renderAssetDetails(assetLabel, fallbackArea, 'concrete');
        return;
      }
      pendingAssetSelection = { assetLabel, fallbackArea };
      if (workScopeAsset) workScopeAsset.textContent = assetDetailsFor(assetLabel, fallbackArea).title;
      if (!workScopeDialog.open) workScopeDialog.showModal();
    }

    function updateDistribution(metrics) {
      if (!distribution) return;
      const denominator = metrics.t || 1;
      const share = metrics.t ? Math.round((metrics.ur / metrics.t) * 100) : 0;
      if (summaryShare) summaryShare.textContent = `${share}% in baseline`;
      distribution.setAttribute('aria-label', `${formatNumber(metrics.t)} scheduled activities; ${formatNumber(metrics.ur)} in the baseline window; ${formatNumber(metrics.od)} with 60 days or less total float`);
      const segments = [
        ['scheduled', Math.max(0, metrics.t - metrics.ur), 'Scheduled outside baseline'],
        ['baseline', Math.max(0, metrics.ur - metrics.od), 'Baseline window, above 60 days float'],
        ['low-float', metrics.od, 'Low-float, 60 days or less'],
      ];
      segments.forEach(([name, count, label]) => {
        const segment = distribution.querySelector(`[data-progress-segment="${name}"]`);
        if (!segment) return;
        segment.style.width = `${(count / denominator) * 100}%`;
        segment.title = `${label}: ${formatNumber(count)}`;
      });
    }

    function updateSummary() {
      const metrics = getMetrics(selectedRows(), asOfValue());
      if (summaryArea) summaryArea.textContent = selectedArea === 'all' ? 'All areas' : selectedArea;
      if (summaryTotal) summaryTotal.textContent = formatNumber(metrics.t);
      if (summaryWindow) summaryWindow.textContent = formatNumber(metrics.ur);
      if (summaryLowFloat) summaryLowFloat.textContent = formatNumber(metrics.od);
      updateDistribution(metrics);
    }

    function renderFilters() {
      filterHost?.querySelectorAll('[data-progress-filter]').forEach((button) => {
        const active = button.dataset.progressFilter === activeFilter;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    }

    function renderAreaButtons() {
      if (!areasHost) return;
      const query = areaSearch?.value.trim().toLocaleLowerCase() || '';
      const names = ['All areas', ...modelAreas];
      if (unplaced.length) names.push('Shared and enabling works');
      areasHost.replaceChildren();
      let visibleCount = 0;

      names.forEach((name) => {
        const area = name === 'All areas' ? 'all' : name;
        const rows = rowsForArea(area);
        const metrics = getMetrics(rows, asOfValue());
        if (area !== 'all' && query && !name.toLocaleLowerCase().includes(query)) return;
        if (area !== 'all' && !matchesFilter(metrics, activeFilter)) return;
        const button = document.createElement('button');
        const label = document.createElement('span');
        const value = document.createElement('span');
        label.textContent = name;
        value.textContent = formatNumber(metrics.t);
        if (metrics.od) {
          const lowFloat = document.createElement('em');
          lowFloat.textContent = `${formatNumber(metrics.od)} ≤60d`;
          value.append(lowFloat);
        }
        button.type = 'button';
        button.dataset.area = area;
        button.className = selectedArea === area ? 'on' : '';
        button.setAttribute('aria-pressed', String(selectedArea === area));
        button.append(label, value);
        button.addEventListener('click', () => selectArea(area));
        areasHost.append(button);
        if (area !== 'all') visibleCount += 1;
      });

      if (!visibleCount) {
        const empty = document.createElement('p');
        empty.className = 'ov3-area-empty';
        empty.textContent = 'No areas match this search and filter.';
        areasHost.append(empty);
      }
    }

    function applyFilter() {
      if (!viewer) return;
      stage.querySelectorAll('.ov3-l[data-area]').forEach((label) => {
        const metrics = getMetrics(byArea.get(label.dataset.area) || [], asOfValue());
        const hidden = !matchesFilter(metrics, activeFilter);
        label.classList.toggle('filter-off', hidden);
        if (hidden) {
          label.setAttribute('aria-hidden', 'true');
          label.tabIndex = -1;
        } else {
          label.removeAttribute('aria-hidden');
          label.removeAttribute('tabindex');
        }
      });
    }

    function updateViewerData() {
      if (!viewer?.data) return;
      const metricsByArea = Object.fromEntries(modelAreas.map((area) => [
        area,
        getMetrics(byArea.get(area) || [], asOfValue()),
      ]));
      viewer.data(metricsByArea);
    }

    function selectArea(area) {
      selectedArea = area || 'all';
      if (viewer) {
        if (selectedArea === 'all') {
          viewer.select('');
          viewer.home();
        } else if (selectedArea !== 'Shared and enabling works') {
          viewer.select(selectedArea);
        }
      }
      updateSummary();
      renderAreaButtons();
    }

    updateSummary();
    renderFilters();
    renderAreaButtons();
    assetDialog?.addEventListener('close', () => assetLayout?.classList.remove('has-asset'));
    assetDialog?.querySelector('[data-progress-asset-close]')?.addEventListener('click', () => assetDialog.close());
    workScopeDialog?.querySelector('[data-progress-scope-close]')?.addEventListener('click', () => workScopeDialog.close());
    workScopeDialog?.addEventListener('close', () => { pendingAssetSelection = null; });
    workScopeDialog?.addEventListener('click', (event) => {
      const choice = event.target?.closest?.('[data-progress-scope-choice]');
      const workScope = choice?.dataset.progressScopeChoice;
      if (!choice || !['concrete', 'block'].includes(workScope) || !pendingAssetSelection) return;
      const selection = pendingAssetSelection;
      pendingAssetSelection = null;
      workScopeDialog.close();
      renderAssetDetails(selection.assetLabel, selection.fallbackArea, workScope);
    });
    stage.addEventListener('click', (event) => {
      const label = event.target?.closest?.('.ov3-l[data-area]');
      if (!label) return;
      const accessibleName = label.getAttribute('aria-label') || label.title || label.textContent.trim();
      const assetLabel = accessibleName.split(':', 1)[0].trim();
      requestAssetWorkScope(assetLabel, label.dataset.area || '');
    });
    if (status) status.textContent = 'Preparing the 3D site view…';
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    viewer = window.KTR3D.init(stage, {
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      pick: (area) => {
        requestAssetWorkScope(area, area);
      },
      aria: (area, metrics, label) => `${label || area} (${area}): ${formatNumber(metrics.t)} scheduled activities, ${formatNumber(metrics.ur)} in the baseline window, ${formatNumber(metrics.od)} with 60 days or less float, ${formatNumber(metrics.hr)} with 30 days or less float`,
    });

    const viewerAreas = Object.keys(viewer?.areas || {});
    if (!viewerAreas.length) throw new Error('The 3D model did not expose any plot areas.');

    const viewerAreasWithoutSchedule = viewerAreas.filter((area) => !byArea.has(area));
    const scheduleAreasWithoutViewer = Array.from(byArea.keys()).filter((area) => !viewerAreas.includes(area));
    if (viewerAreasWithoutSchedule.length || scheduleAreasWithoutViewer.length) {
      const details = [
        viewerAreasWithoutSchedule.length ? `Missing REV-09 data for: ${viewerAreasWithoutSchedule.join(', ')}` : '',
        scheduleAreasWithoutViewer.length ? `Not present in the 3D model: ${scheduleAreasWithoutViewer.join(', ')}` : '',
      ].filter(Boolean).join('. ');
      throw new Error(`REV-09 schedule areas do not match the 3D model. ${details}.`);
    }
    modelAreas = viewerAreas;

    const tourTrigger = visualization.querySelector('[data-progress-tour-start]');
    const tourDialog = visualization.querySelector('[data-progress-tour-dialog]');
    if (tourTrigger && tourDialog?.showModal) {
      const tourCount = tourDialog.querySelector('[data-progress-tour-count]');
      const tourTitle = tourDialog.querySelector('[data-progress-tour-title]');
      const tourDescription = tourDialog.querySelector('[data-progress-tour-description]');
      const previousButton = tourDialog.querySelector('[data-progress-tour-previous]');
      const nextButton = tourDialog.querySelector('[data-progress-tour-next]');
      const closeButton = tourDialog.querySelector('[data-progress-tour-close]');
      const tourSteps = [
        {
          selector: '[data-progress-date]',
          title: 'Choose a schedule date',
          description: 'Set the as-of date to calculate which REV-09 activities are active and their float.',
        },
        {
          selector: '[data-progress-filters]',
          title: 'Narrow by schedule risk',
          description: 'Low-float shows areas with 60 days or less total float. High risk narrows that to 30 days or less.',
        },
        {
          selector: '.ov3-l[data-area]:not(.filter-off)',
          title: 'Find and focus a building',
          description: 'Green tags identify each plotted building. Select a tag to focus that area and inspect its schedule signals.',
        },
        {
          selector: '.ov3-ctl',
          title: 'Navigate the 3D model',
          description: 'Reset view restores the full site; Labels toggles tags; the arrows turn the view, + and − zoom, and Fullscreen expands the model.',
        },
      ];
      let activeTourStep = 0;

      function renderTourStep() {
        const step = tourSteps[activeTourStep];
        visualization.querySelectorAll('.progress-tour-highlight').forEach((element) => {
          element.classList.remove('progress-tour-highlight');
        });
        const target = visualization.querySelector(step.selector) || stage;
        target.classList.add('progress-tour-highlight');
        tourCount.textContent = `Step ${activeTourStep + 1} of ${tourSteps.length}`;
        tourTitle.textContent = step.title;
        tourDescription.textContent = step.description;
        previousButton.disabled = activeTourStep === 0;
        nextButton.textContent = activeTourStep === tourSteps.length - 1 ? 'Finish walkthrough' : 'Next';
      }

      tourTrigger.addEventListener('click', () => {
        activeTourStep = 0;
        renderTourStep();
        tourDialog.showModal();
        closeButton.focus();
      });
      previousButton.addEventListener('click', () => {
        if (activeTourStep === 0) return;
        activeTourStep -= 1;
        renderTourStep();
      });
      nextButton.addEventListener('click', () => {
        if (activeTourStep === tourSteps.length - 1) {
          tourDialog.close();
          return;
        }
        activeTourStep += 1;
        renderTourStep();
      });
      closeButton.addEventListener('click', () => tourDialog.close());
      tourDialog.addEventListener('close', () => {
        visualization.querySelectorAll('.progress-tour-highlight').forEach((element) => {
          element.classList.remove('progress-tour-highlight');
        });
      });
    }

    filterHost?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-progress-filter]');
      if (!button) return;
      activeFilter = button.dataset.progressFilter || 'all';
      if (selectedArea !== 'all' && !matchesFilter(getMetrics(rowsForArea(selectedArea), asOfValue()), activeFilter)) {
        selectArea('all');
      }
      renderFilters();
      applyFilter();
      renderAreaButtons();
    });

    areaSearch?.addEventListener('input', renderAreaButtons);
    controls?.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      const action = button?.dataset.z;
      if (action === 'in') viewer.zoomBy(0.8);
      else if (action === 'out') viewer.zoomBy(1.25);
      else if (action === 'l') viewer.turn(-0.5);
      else if (action === 'r') viewer.turn(0.5);
      else if (action === 'home') selectArea('all');
      else if (action === 'labels') {
        const showLabels = button.getAttribute('aria-pressed') !== 'true';
        stage.classList.toggle('labels-hidden', !showLabels);
        button.setAttribute('aria-pressed', String(showLabels));
        button.textContent = showLabels ? 'Labels on' : 'Labels off';
      } else if (action === 'fullscreen') {
        const fullscreenTarget = assetLayout || stage;
        const fullscreenAction = document.fullscreenElement === fullscreenTarget
          ? document.exitFullscreen?.()
          : fullscreenTarget.requestFullscreen?.();
        fullscreenAction?.catch(() => {
          button.title = 'Fullscreen is unavailable in this preview context';
        });
      }
    });

    document.addEventListener('fullscreenchange', () => {
      const fullscreenButton = controls?.querySelector('[data-z="fullscreen"]');
      const isFullscreen = document.fullscreenElement === (assetLayout || stage);
      if (!fullscreenButton) return;
      fullscreenButton.textContent = isFullscreen ? 'Exit fullscreen' : 'Fullscreen';
      fullscreenButton.setAttribute('aria-label', isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen');
      fullscreenButton.title = isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen';
    });

    dateInput?.addEventListener('change', () => {
      updateViewerData();
      if (selectedArea !== 'all' && !matchesFilter(getMetrics(rowsForArea(selectedArea), asOfValue()), activeFilter)) {
        selectArea('all');
      }
      applyFilter();
      renderAreaButtons();
    });

    updateViewerData();
    applyFilter();
    if (status) status.hidden = true;
  } catch (error) {
    root.dataset.sceneMounted = 'false';
    const detail = error instanceof Error ? error.message : 'An unknown viewer error occurred.';
    if (status) status.textContent = `Progress viewer error: ${detail} Reload the Progress tab to retry.`;
    console.warn('Progress visualization could not be initialized:', error);
  }
}
