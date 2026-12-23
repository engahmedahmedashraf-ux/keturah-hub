(() => {
  'use strict';

  const assets = Array.isArray(window.KETURAH_TC_ASSETS) ? window.KETURAH_TC_ASSETS : [];
  const meta = window.KETURAH_TC_META || {};
  const systems = [
    { key: 'Electrical', label: 'Electrical Systems' },
    { key: 'Mechanical', label: 'Mechanical Systems' },
    { key: 'Fire Fighting', label: 'Fire Fighting Systems' },
    { key: 'Plumbing', label: 'Plumbing Systems' },
    { key: 'Conveying', label: 'Conveying Systems' },
  ];
  const floatBands = [
    { key: 'tight', label: 'Tight (≤60d)', tone: 'gold', matches: value => value <= 60 },
    { key: 'watch', label: 'Watch (61–180d)', tone: 'blue', matches: value => value > 60 && value <= 180 },
    { key: 'comfortable', label: 'Comfortable (>180d)', tone: 'soft', matches: value => value > 180 },
  ];
  const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const monthFormat = new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const rows = assets.flatMap(asset => (asset.systems || []).map(system => ({
    asset: asset.name,
    group: asset.region,
    system: system[0],
    duration: Number(system[1]),
    start: system[2],
    finish: system[3],
    lateStart: system[4],
    lateFinish: system[5],
    cost: Number(system[6]),
    float: Number(system[7]),
  })));
  const byId = id => document.getElementById(id);
  const els = {
    search: byId('tc-search'), group: byId('tc-group'), asset: byId('tc-asset'),
    system: byId('tc-system'), dateMode: byId('tc-date-mode'), dateFrom: byId('tc-date-from'),
    dateTo: byId('tc-date-to'), float: byId('tc-float'), reset: byId('tc-reset'),
    export: byId('tc-export'), resultCount: byId('tc-result-count'), budget: byId('tc-kpi-budget'),
    activities: byId('tc-kpi-activities'), assets: byId('tc-kpi-assets'), tightestFloat: byId('tc-kpi-float'),
    tightestAsset: byId('tc-kpi-float-asset'), window: byId('tc-kpi-window'), systemChart: byId('tc-system-chart'),
    monthChart: byId('tc-month-chart'), monthTitle: byId('tc-month-title'), floatDonut: byId('tc-float-donut'),
    floatLegend: byId('tc-float-legend'), assetChart: byId('tc-asset-chart'), table: byId('tc-table-body'),
    empty: byId('tc-empty-state'), visibleCount: byId('tc-visible-count'), dataDate: byId('tc-data-date'),
    sourceLabel: byId('tc-source-label'),
  };

  function parseDate(value) {
    if (!value) return null;
    const match = String(value).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})$/);
    if (!match) return null;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months.findIndex(item => item.toLowerCase() === match[2].toLowerCase());
    if (month < 0) return null;
    const yearValue = Number(match[3]);
    const year = match[3].length === 2 ? 2000 + yearValue : yearValue;
    return new Date(Date.UTC(year, month, Number(match[1])));
  }

  function toInputDate(value) {
    const date = parseDate(value);
    return date ? date.toISOString().slice(0, 10) : '';
  }

  function parseInputDate(value) {
    if (!value) return null;
    const time = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(time) ? time : null;
  }

  function dateTime(value) {
    const date = parseDate(value);
    return date ? date.getTime() : null;
  }

  function option(select, value, label) {
    select.add(new Option(label, value));
  }

  function initializeFilters() {
    const groups = [...new Set(assets.map(asset => asset.region))];
    groups.forEach(group => option(els.group, group, group));
    assets.forEach(asset => option(els.asset, asset.name, asset.name));
    systems.forEach(system => option(els.system, system.key, system.label));
    els.dataDate.textContent = meta.dataDate ? meta.dataDate.replaceAll('-', ' ') : 'Rev-09 source PDF';
    els.sourceLabel.textContent = 'Source: Keturah Resort Programme Rev-09 · supplied Testing & Commissioning schedule PDF';
    els.dateFrom.value = toInputDate(meta.programmeStart);
    els.dateTo.value = toInputDate(meta.programmeFinish);
  }

  function currentDateBounds(mode) {
    const startKey = mode === 'late' ? 'lateStart' : 'start';
    const finishKey = mode === 'late' ? 'lateFinish' : 'finish';
    const starts = rows.map(row => dateTime(row[startKey])).filter(Number.isFinite);
    const finishes = rows.map(row => dateTime(row[finishKey])).filter(Number.isFinite);
    if (!starts.length || !finishes.length) return { start: '', finish: '' };
    return {
      start: new Date(Math.min(...starts)).toISOString().slice(0, 10),
      finish: new Date(Math.max(...finishes)).toISOString().slice(0, 10),
    };
  }

  function selectedRows() {
    const query = els.search.value.trim().toLocaleLowerCase();
    const group = els.group.value;
    const asset = els.asset.value;
    const system = els.system.value;
    const mode = els.dateMode.value;
    const startKey = mode === 'late' ? 'lateStart' : 'start';
    const finishKey = mode === 'late' ? 'lateFinish' : 'finish';
    const from = parseInputDate(els.dateFrom.value);
    const to = parseInputDate(els.dateTo.value);
    const floatBand = floatBands.find(item => item.key === els.float.value);

    return rows.filter(row => {
      if (group !== 'all' && row.group !== group) return false;
      if (asset !== 'all' && row.asset !== asset) return false;
      if (system !== 'all' && row.system !== system) return false;
      if (query && !`${row.asset} ${row.group} ${row.system}`.toLocaleLowerCase().includes(query)) return false;
      if (floatBand && !floatBand.matches(row.float)) return false;
      const activityStart = dateTime(row[startKey]);
      const activityFinish = dateTime(row[finishKey]);
      if (from !== null && activityFinish !== null && activityFinish < from) return false;
      if (to !== null && activityStart !== null && activityStart > to) return false;
      return true;
    });
  }

  function formatAED(value) {
    return `AED ${numberFormat.format(Math.round(value || 0))}`;
  }

  function summarize(filtered) {
    const total = filtered.reduce((sum, row) => sum + row.cost, 0);
    const distinctAssets = new Set(filtered.map(row => row.asset));
    const tightest = filtered.reduce((best, row) => !best || row.float < best.float ? row : best, null);
    els.budget.textContent = formatAED(total);
    els.activities.textContent = numberFormat.format(filtered.length);
    els.assets.textContent = numberFormat.format(distinctAssets.size);
    els.tightestFloat.textContent = tightest ? `${numberFormat.format(tightest.float)}d` : '—';
    els.tightestAsset.textContent = tightest ? `${tightest.asset} · total float` : 'Total float · calendar days';
    els.window.textContent = `${els.dateMode.value === 'late' ? 'Late-date' : 'Baseline'} window`;
    els.resultCount.textContent = `${numberFormat.format(filtered.length)} work packages · ${numberFormat.format(distinctAssets.size)} assets`;
    els.visibleCount.textContent = `${numberFormat.format(filtered.length)} visible records`;
    els.empty.hidden = filtered.length > 0;
  }

  function makeEmpty(container, message) {
    container.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'tc-empty-chart';
    empty.textContent = message;
    container.appendChild(empty);
  }

  function renderBarChart(container, entries, valueLabel, clickHandler) {
    container.replaceChildren();
    if (!entries.length) return makeEmpty(container, 'No matching records for these filters.');
    const maxValue = Math.max(...entries.map(entry => entry.value), 0);
    entries.forEach(entry => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'tc-bar-row';
      row.setAttribute('aria-label', `${entry.label}: ${valueLabel(entry.value)}. Click to filter.`);
      row.title = `${entry.label} · ${valueLabel(entry.value)}`;
      row.addEventListener('click', () => clickHandler(entry));
      const label = document.createElement('span');
      label.className = 'tc-bar-label';
      label.textContent = entry.label;
      const track = document.createElement('span');
      track.className = 'tc-bar-track';
      const fill = document.createElement('span');
      fill.className = 'tc-bar-fill';
      fill.style.width = `${maxValue > 0 ? Math.max(2, (entry.value / maxValue) * 100) : 0}%`;
      track.appendChild(fill);
      const value = document.createElement('span');
      value.className = 'tc-bar-value';
      value.textContent = valueLabel(entry.value);
      row.append(label, track, value);
      container.appendChild(row);
    });
  }

  function groupBy(rowsToGroup, keyGetter) {
    const groups = new Map();
    rowsToGroup.forEach(row => {
      const key = keyGetter(row);
      const current = groups.get(key) || { label: key, value: 0, count: 0 };
      current.value += row.cost;
      current.count += 1;
      groups.set(key, current);
    });
    return [...groups.values()];
  }

  function renderSystemChart(filtered) {
    const entries = systems.map(system => {
      const matches = filtered.filter(row => row.system === system.key);
      return { label: system.label, key: system.key, value: matches.reduce((sum, row) => sum + row.cost, 0), count: matches.length };
    }).filter(entry => entry.count > 0);
    renderBarChart(els.systemChart, entries, formatAED, entry => {
      els.system.value = entry.key;
      render();
    });
  }

  function renderAssetChart(filtered) {
    const entries = groupBy(filtered, row => row.asset).sort((a, b) => b.value - a.value).slice(0, 8);
    renderBarChart(els.assetChart, entries, formatAED, entry => {
      els.asset.value = entry.label;
      els.group.value = assets.find(asset => asset.name === entry.label)?.region || 'all';
      renderAssetOptions();
      els.asset.value = entry.label;
      render();
    });
  }

  function renderMonthChart(filtered) {
    els.monthChart.replaceChildren();
    const mode = els.dateMode.value;
    const finishKey = mode === 'late' ? 'lateFinish' : 'finish';
    els.monthTitle.textContent = `${mode === 'late' ? 'Late' : 'Baseline'} finish profile`;
    const months = new Map();
    filtered.forEach(row => {
      const date = parseDate(row[finishKey]);
      if (!date) return;
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      const month = months.get(key) || { date, count: 0 };
      month.count += 1;
      months.set(key, month);
    });
    if (!months.size) return makeEmpty(els.monthChart, 'No monthly finishes in the selected window.');
    const entries = [...months.values()].sort((a, b) => a.date - b.date);
    const maxCount = Math.max(...entries.map(entry => entry.count));
    entries.forEach(entry => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tc-month';
      const label = monthFormat.format(entry.date);
      button.setAttribute('aria-label', `${entry.count} work packages finishing in ${label}`);
      button.title = `${label} · ${entry.count} work packages`;
      const count = document.createElement('span');
      count.className = 'tc-month-count';
      count.textContent = String(entry.count);
      const track = document.createElement('span');
      track.className = 'tc-month-track';
      const fill = document.createElement('span');
      fill.className = 'tc-month-fill';
      fill.style.height = `${Math.max(3, (entry.count / maxCount) * 100)}%`;
      track.appendChild(fill);
      const monthLabel = document.createElement('span');
      monthLabel.className = 'tc-month-label';
      monthLabel.textContent = label;
      button.append(count, track, monthLabel);
      els.monthChart.appendChild(button);
    });
  }

  function renderFloatChart(filtered) {
    const counts = floatBands.map(band => ({ ...band, count: filtered.filter(row => band.matches(row.float)).length }));
    const total = counts.reduce((sum, band) => sum + band.count, 0);
    let cursor = 0;
    const colors = { gold: 'var(--tc-gold)', blue: 'var(--tc-blue)', soft: 'rgba(88, 181, 239, .38)' };
    const stops = counts.map(band => {
      const start = total ? (cursor / total) * 100 : 0;
      cursor += band.count;
      const end = total ? (cursor / total) * 100 : 100;
      return `${colors[band.tone]} ${start}% ${end}%`;
    });
    els.floatDonut.style.background = total ? `conic-gradient(${stops.join(', ')})` : 'var(--tc-soft)';
    els.floatDonut.setAttribute('aria-label', `Float health distribution across ${numberFormat.format(total)} work packages`);
    els.floatLegend.replaceChildren();
    counts.forEach(band => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tc-float-filter';
      button.setAttribute('aria-label', `Filter by ${band.label}: ${band.count} activities`);
      const dot = document.createElement('span');
      dot.className = 'tc-float-dot';
      dot.style.background = colors[band.tone];
      const label = document.createElement('span');
      label.textContent = band.label;
      const count = document.createElement('strong');
      count.textContent = numberFormat.format(band.count);
      button.append(dot, label, count);
      button.addEventListener('click', () => {
        els.float.value = els.float.value === band.key ? 'all' : band.key;
        render();
      });
      els.floatLegend.appendChild(button);
    });
  }

  function renderTable(filtered) {
    els.table.replaceChildren();
    const ordered = [...filtered].sort((a, b) => (dateTime(a.start) || 0) - (dateTime(b.start) || 0) || a.asset.localeCompare(b.asset));
    ordered.forEach(row => {
      const tableRow = document.createElement('tr');
      const values = [row.asset, row.group, systems.find(system => system.key === row.system)?.label || row.system, `${numberFormat.format(row.duration)} days`, row.start, row.finish, row.lateFinish, numberFormat.format(row.cost)];
      values.forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value;
        tableRow.appendChild(cell);
      });
      const floatCell = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'tc-float-badge';
      const band = floatBands.find(item => item.matches(row.float));
      badge.dataset.band = band ? band.key : '';
      badge.textContent = `${numberFormat.format(row.float)}d`;
      floatCell.appendChild(badge);
      tableRow.appendChild(floatCell);
      els.table.appendChild(tableRow);
    });
  }

  function render() {
    const filtered = selectedRows();
    summarize(filtered);
    renderSystemChart(filtered);
    renderMonthChart(filtered);
    renderFloatChart(filtered);
    renderAssetChart(filtered);
    renderTable(filtered);
  }

  function renderAssetOptions() {
    const current = els.asset.value;
    const selectedGroup = els.group.value;
    els.asset.replaceChildren(new Option('All assets', 'all'));
    assets.filter(asset => selectedGroup === 'all' || asset.region === selectedGroup)
      .forEach(asset => option(els.asset, asset.name, asset.name));
    els.asset.value = [...els.asset.options].some(item => item.value === current) ? current : 'all';
  }

  function exportCSV() {
    const filtered = selectedRows();
    const header = ['Asset', 'Asset Group', 'Testing System', 'Original Duration (days)', 'BL Start', 'BL Finish', 'Late Start', 'Late Finish', 'Budget (AED)', 'Total Float (days)'];
    const lines = [header, ...filtered.map(row => [row.asset, row.group, `${row.system} Systems`, row.duration, row.start, row.finish, row.lateStart, row.lateFinish, row.cost, row.float])];
    const csv = lines.map(line => line.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'keturah-testing-commissioning-rev09.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function resetFilters() {
    els.search.value = '';
    els.group.value = 'all';
    els.asset.value = 'all';
    els.system.value = 'all';
    els.dateMode.value = 'baseline';
    els.float.value = 'all';
    const bounds = currentDateBounds('baseline');
    els.dateFrom.value = bounds.start;
    els.dateTo.value = bounds.finish;
    renderAssetOptions();
    render();
  }

  if (!rows.length) {
    els.resultCount.textContent = 'No schedule data is available.';
    return;
  }

  initializeFilters();
  [els.search, els.group, els.asset, els.system, els.dateMode, els.dateFrom, els.dateTo, els.float]
    .forEach(control => {
      control.addEventListener('input', () => {
        if (control === els.group) renderAssetOptions();
        render();
      });
      control.addEventListener('change', () => {
        if (control === els.group) renderAssetOptions();
        render();
      });
    });
  els.dateMode.addEventListener('change', () => {
    const bounds = currentDateBounds(els.dateMode.value);
    els.dateFrom.value = bounds.start;
    els.dateTo.value = bounds.finish;
    render();
  });
  els.reset.addEventListener('click', resetFilters);
  els.export.addEventListener('click', exportCSV);
  render();
})();
