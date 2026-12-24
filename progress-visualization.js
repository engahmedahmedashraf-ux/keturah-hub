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
  return {
    t: activities.length,
    ur: active.length,
    od: active.filter((activity) => Number(activity.totalFloatDays) <= 60).length,
  };
}

export async function mountProgressVisualization(root) {
  if (!root || root.dataset.sceneMounted === 'true') return;
  root.dataset.sceneMounted = 'true';

  const stage = root.querySelector('[data-progress-stage]');
  const status = root.querySelector('[data-progress-status]');
  const dateInput = root.querySelector('[data-progress-date]')
    || root.parentElement?.querySelector('[data-progress-date]');
  const areasHost = root.querySelector('[data-progress-areas]');
  const summaryArea = root.querySelector('[data-progress-area]');
  const summaryTotal = root.querySelector('[data-progress-total]');
  const summaryWindow = root.querySelector('[data-progress-window]');
  const summaryLowFloat = root.querySelector('[data-progress-low-float]');
  const controls = root.querySelector('.ov3-ctl');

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
    const allRows = activities;
    const asOfValue = () => dateInput?.value || new Date().toISOString().slice(0, 10);
    const selectedRows = () => {
      if (selectedArea === 'all') return allRows;
      if (selectedArea === 'Shared and enabling works') return unplaced;
      return byArea.get(selectedArea) || [];
    };

    function updateSummary() {
      const metrics = getMetrics(selectedRows(), asOfValue());
      if (summaryArea) summaryArea.textContent = selectedArea === 'all' ? 'All areas' : selectedArea;
      if (summaryTotal) summaryTotal.textContent = formatNumber(metrics.t);
      if (summaryWindow) summaryWindow.textContent = formatNumber(metrics.ur);
      if (summaryLowFloat) summaryLowFloat.textContent = formatNumber(metrics.od);
    }

    function renderAreaButtons() {
      if (!areasHost) return;
      const names = ['All areas', ...modelAreas];
      if (unplaced.length) names.push('Shared and enabling works');
      areasHost.replaceChildren();

      names.forEach((name) => {
        const area = name === 'All areas' ? 'all' : name;
        const rows = area === 'all'
          ? allRows
          : area === 'Shared and enabling works'
            ? unplaced
            : byArea.get(area) || [];
        const metrics = getMetrics(rows, asOfValue());
        const button = document.createElement('button');
        const label = document.createElement('span');
        const value = document.createElement('span');
        label.textContent = name;
        value.textContent = formatNumber(metrics.t);
        if (metrics.od) {
          const lowFloat = document.createElement('em');
          lowFloat.textContent = formatNumber(metrics.od);
          value.append(lowFloat);
        }
        button.type = 'button';
        button.className = selectedArea === area ? 'on' : '';
        button.setAttribute('aria-pressed', String(selectedArea === area));
        button.append(label, value);
        button.addEventListener('click', () => selectArea(area));
        areasHost.append(button);
      });
    }

    function updateViewerData() {
      if (!viewer) return;
      const asOf = asOfValue();
      const modelData = Object.fromEntries(modelAreas.map((area) => [area, getMetrics(byArea.get(area) || [], asOf)]));
      viewer.data(modelData);
      updateSummary();
      renderAreaButtons();
    }

    function selectArea(area) {
      selectedArea = area || 'all';
      if (viewer) {
        if (selectedArea === 'all') {
          viewer.select('');
          viewer.home();
        } else {
          viewer.select(selectedArea);
        }
      }
      updateSummary();
      renderAreaButtons();
    }

    updateSummary();
    renderAreaButtons();
    if (status) status.textContent = 'Preparing the 3D site view…';
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    viewer = window.KTR3D.init(stage, {
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      pick: (area) => selectArea(area),
      aria: (area, metrics) => `${area}: ${formatNumber(metrics.t)} scheduled activities, ${formatNumber(metrics.ur)} in the baseline window, ${formatNumber(metrics.od)} with 60 days or less float`,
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

    controls?.addEventListener('click', (event) => {
      const action = event.target.closest('button')?.dataset.z;
      if (action === 'in') viewer.zoomBy(0.8);
      else if (action === 'out') viewer.zoomBy(1.25);
      else if (action === 'l') viewer.turn(-0.5);
      else if (action === 'r') viewer.turn(0.5);
      else if (action === 'home') selectArea('all');
    });

    dateInput?.addEventListener('change', () => {
      updateViewerData();
      if (selectedArea !== 'all' && selectedArea !== 'Shared and enabling works') viewer.select(selectedArea);
    });

    updateViewerData();
    if (status) status.hidden = true;
  } catch (error) {
    root.dataset.sceneMounted = 'false';
    const detail = error instanceof Error ? error.message : 'An unknown viewer error occurred.';
    if (status) status.textContent = `Progress viewer error: ${detail} Reload the Progress tab to retry.`;
    console.warn('Progress visualization could not be initialized:', error);
  }
}
