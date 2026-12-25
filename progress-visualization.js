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
  const assetDialogRows = assetDialog?.querySelector('[data-progress-asset-rows]');
  const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
  };
  const castingTargetsByAsset = {
    'plot16-b02': { B2: '', B1: '', GF: '', '1F': '', '2F': '2026-12-05', '3F': '2026-12-17', '4F': '2026-12-29', '5F': '2027-01-10', '6F': '2027-01-22', '7F': '2027-02-03', RF: '2027-02-15', TRF: '2027-02-21' },
    'plot16-b01': { B2: '', B1: '', GF: '', '1F': '2026-12-17', '2F': '2026-12-29', '3F': '2027-01-10', '4F': '2027-01-22', '5F': '2027-02-03', '6F': '2027-02-15', '7F': '2027-02-27', RF: '2027-03-11', TRF: '2027-03-17' },
    'mansion-02': { B: '', GF: '', '1F': '', '2F': '', RF: '' },
    'mansion-03': { B: '', GF: '', '1F': '', '2F': '', RF: '2026-12-08' },
    'mansion-04': { B: '', GF: '2026-11-30', '1F': '2026-12-25', '2F': '2027-01-19', RF: '2027-01-29' },
    'mansion-05': { B: '', GF: '2026-12-22', '1F': '2027-01-16', '2F': '2027-02-10', RF: '2027-02-20' },
    'mansion-06': { B: '2026-12-10', GF: '2027-01-24', '1F': '2027-02-18', '2F': '2027-03-15', RF: '2027-03-25' },
    'mansion-07': { B: '2026-12-18', GF: '2027-01-17', '1F': '2027-02-06', '2F': '2027-02-26', RF: '2027-03-08' },
    'mansion-08': { B: '2027-01-07', GF: '2027-02-06', '1F': '2027-02-26', '2F': '2027-03-18', RF: '2027-03-25' },
    'mansion-09': { B: '2026-11-30', GF: '2026-12-30', '1F': '2027-01-19', '2F': '2027-02-08', RF: '2027-02-15' },
    'mansion-10': { B: '2026-12-20', GF: '2027-01-19', '1F': '2027-02-08', '2F': '2027-02-28', RF: '2027-03-07' },
    'mansion-11': { B: '', GF: '2026-12-21', '1F': '2027-01-15', '2F': '2027-02-09', RF: '2027-02-19' },
    'mansion-12': { B: '', GF: '', '1F': '2026-12-11', '2F': '2027-01-05', RF: '2027-01-15' },
    'mansion-13': { B: '', GF: '2026-12-20', '1F': '2027-01-14', '2F': '2027-02-08', RF: '2027-02-18' },
  };
  const actualFinish = (activity) => activity.actualFinish || '';
  const isPlot14Asset = (assetId, activity = {}) => activity.group === 'PLOT14'
    || assetId === 'plot-14'
    || String(assetId || '').startsWith('plot14-');
  const isUnmappedPlotAsset = (assetId) => isPlot14Asset(assetId)
    || assetId === 'plot-16'
    || String(assetId || '').startsWith('plot16-');
  const mansionCastingStages = ['RF', '2F', '1F', 'GF', 'B'];
  const plot16CastingStages = ['TRF', 'RF', '7F', '6F', '5F', '4F', '3F', '2F', '1F', 'GF', 'B1', 'B2'];
  const castingStagesByAsset = Object.fromEntries(Object.keys(castingTargetsByAsset).map((assetId) => [
    assetId,
    assetId.startsWith('plot16-') ? plot16CastingStages : mansionCastingStages,
  ]));
  const castingStageFromName = (activity, assetId) => {
    const name = String(activity.name || '').trim();
    if (/\b(?:finishes?|mep|canopy|terrace|staircases?)\b/i.test(name)) return '';
    if (/\b(?:top\s+roof|penthouse)\b/i.test(name)) return 'TRF';
    if (/\bbasement\s*\(?0?2\)?(?:\s+floor)?\b/i.test(name)) return 'B2';
    if (/\bbasement\s*\(?0?1\)?(?:\s+floor)?\b/i.test(name)) return 'B1';
    if (/\braft\b/i.test(name)) return String(assetId || '').startsWith('mansion-') ? 'B' : 'B2';
    if (/\bground\s+(?:floor|slab)\b/i.test(name)) return 'GF';
    if (/\b(?:first|1st)\s+floor\b|\blevel\s*(?:0?1|one)\b/i.test(name)) return '1F';
    if (/\b(?:second|2nd)\s+floor\b|\blevel\s*(?:0?2|two)\b/i.test(name)) return '2F';
    if (/\b(?:third|3rd)\s+floor\b|\blevel\s*(?:0?3|three)\b/i.test(name)) return '3F';
    if (/\b(?:fourth|4th)\s*floor\b|\blevel\s*(?:0?4|four)\b/i.test(name)) return '4F';
    if (/\b(?:fifth|fivth|5th)\s+floor\b|\blevel\s*(?:0?5|five)\b/i.test(name)) return '5F';
    if (/\b(?:sixth|six|6th)\s+floor\b|\blevel\s*(?:0?6|six)\b/i.test(name)) return '6F';
    if (/\b(?:seventh|seven|7th)\s+floor\b|\blevel\s*(?:0?7|seven)\b/i.test(name)) return '7F';
    if (/\broof\b/i.test(name)) return 'RF';
    return '';
  };
  const castingStageForActivity = (activity, assetId, assetActivities) => {
    const directStage = castingStageFromName(activity, assetId);
    if (directStage) return directStage;
    if (!/\bbeams\s*\/\s*pt\s+slab\b/i.test(activity.name || '')) return '';
    const matchedStages = [...new Set(assetActivities
      .filter((candidate) => candidate !== activity && candidate.lateFinish === activity.lateFinish)
      .map((candidate) => castingStageFromName(candidate, assetId))
      .filter(Boolean))];
    return matchedStages.length === 1 ? matchedStages[0] : '';
  };
  const targetFinish = (activity, details, assetActivities = []) => {
    const assetId = details?.meta?.id || activity.unitId || activity.assetId || '';
    if (isPlot14Asset(assetId, activity)) return '';
    const isPdfAsset = Object.prototype.hasOwnProperty.call(castingTargetsByAsset, assetId)
      || assetId === 'plot-16'
      || String(assetId).startsWith('plot16-')
      || /^mansion-(?:0[2-9]|1[0-3])$/.test(String(assetId));
    if (isPdfAsset) {
      const stage = activity.castingStage || castingStageForActivity(activity, assetId, assetActivities);
      return stage ? castingTargetsByAsset[assetId]?.[stage] || '' : '';
    }
    return activity.lateFinish || activity.baselineFinish || '';
  };
  const delayInDays = (activity, details, assetActivities) => {
    const target = targetFinish(activity, details, assetActivities);
    const actual = actualFinish(activity);
    if (!target || !actual) return null;
    const targetTime = Date.parse(`${target}T00:00:00Z`);
    const actualTime = Date.parse(`${actual}T00:00:00Z`);
    if (!Number.isFinite(targetTime) || !Number.isFinite(actualTime)) return null;
    return Math.round((actualTime - targetTime) / 86400000);
  };
  const formatDelay = (activity, details, assetActivities) => {
    const days = delayInDays(activity, details, assetActivities);
    if (days === null) return '—';
    if (days === 0) return 'On time';
    return `${Math.abs(days)} days ${days > 0 ? 'late' : 'early'}`;
  };
  const floorActivityPattern = /\b(?:floor|level|roof|basement|raft|slab)\b/i;
  const normalizeAssetCode = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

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
      const matchingUnit = units.find(({ unit }) => {
        const match = normalizeAssetCode(unit.id).match(/([bgcf])0?(\d{1,2})$/);
        if (!match) return false;
        const unitCode = `${match[1]}${String(Number(match[2])).padStart(2, '0')}`;
        return code === unitCode || code.startsWith(unitCode);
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

    function assetScheduleRows(details) {
      const meta = details.meta;
      const assetId = meta?.id;
      const assetActivities = activities.filter((activity) => (
        (assetId && (activity.assetId === assetId || activity.unitId === assetId))
        || (Number.isInteger(meta?.number) && activity.mansionNumber === meta.number)
      ));
      const castingStages = castingStagesByAsset[assetId];
      if (castingStages) {
        const rows = castingStages.map((castingStage) => {
          const matchingActivities = assetActivities.filter((activity) => (
            castingStageForActivity(activity, assetId, assetActivities) === castingStage
          ));
          const preferredActivity = matchingActivities.find((activity) => {
            const name = activity.name || '';
            if (['B', 'B2'].includes(castingStage) && /\braft\s+stage\b/i.test(name)) return true;
            if (castingStage === 'GF' && /\b(?:ground\s+floor\s+slab|ground\s+slab\s+stage)\b/i.test(name)) return true;
            if (/^[1-7]F$/.test(castingStage) && /\bbeams\s*\/\s*pt\s+slab\b/i.test(name)) return true;
            if (castingStage === 'RF' && /\broof\s+floor\b|^roof$/i.test(name)) return true;
            if (castingStage === 'TRF' && /\b(?:top\s+roof|penthouse)\b/i.test(name)) return true;
            return false;
          }) || matchingActivities[0] || {};
          return { ...preferredActivity, name: castingStage, castingStage, isCastingStage: true };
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

    function renderAssetDetails(assetLabel, fallbackArea) {
      if (!assetDialog || !assetDialogTitle) return;
      const details = assetDetailsFor(assetLabel, fallbackArea);
      assetDialogTitle.textContent = details.title;
      if (assetDialogLabel) assetDialogLabel.textContent = details.label;

      if (assetDialogRows) {
        const fragment = document.createDocumentFragment();
        const { rows, activities: assetActivities } = assetScheduleRows(details);
        rows.forEach((activity) => {
          const row = document.createElement('tr');
          if (activity.isOverall) row.classList.add('is-summary');

          const milestone = document.createElement('th');
          milestone.scope = 'row';
          milestone.textContent = activity.name || 'Scheduled activity';

          const target = document.createElement('td');
          const targetDate = targetFinish(activity, details, assetActivities);
          target.textContent = targetDate ? formatDate(targetDate) : '';

          const baseline = document.createElement('td');
          baseline.textContent = formatDate(activity.baselineFinish);

          const actual = document.createElement('td');
          actual.textContent = formatDate(actualFinish(activity));

          const delay = document.createElement('td');
          const days = delayInDays(activity, details, assetActivities);
          delay.textContent = formatDelay(activity, details, assetActivities);
          if (days !== null) delay.dataset.delay = days > 0 ? 'late' : days < 0 ? 'early' : 'on-time';

          row.append(milestone, target, baseline, actual, delay);
          fragment.append(row);
        });

        if (!rows.length && !isUnmappedPlotAsset(details.meta?.id)) {
          const row = document.createElement('tr');
          const message = document.createElement('td');
          message.colSpan = 5;
          message.textContent = 'No floor or level milestones are available for this asset.';
          row.append(message);
          fragment.append(row);
        }
        assetDialogRows.replaceChildren(fragment);
      }

      assetLayout?.classList.add('has-asset');
      if (!assetDialog.open) assetDialog.show();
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
    if (status) status.textContent = 'Preparing the 3D site view…';
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    viewer = window.KTR3D.init(stage, {
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      pick: (area) => {
        renderAssetDetails(area, area);
      },
      aria: (area, metrics, label) => `${label || area} (${area}): ${formatNumber(metrics.t)} scheduled activities, ${formatNumber(metrics.ur)} in the baseline window, ${formatNumber(metrics.od)} with 60 days or less float, ${formatNumber(metrics.hr)} with 30 days or less float`,
    });
    assetDialog?.addEventListener('close', () => assetLayout?.classList.remove('has-asset'));
    assetDialog?.querySelector('[data-progress-asset-close]')?.addEventListener('click', () => assetDialog.close());
    stage.addEventListener('click', (event) => {
      const label = event.target?.closest?.('.ov3-l[data-area]');
      if (!label) return;
      renderAssetDetails(label.textContent.trim(), label.dataset.area || '');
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
