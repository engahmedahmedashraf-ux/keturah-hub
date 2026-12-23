(() => {
  const root = document.getElementById('tc-dashboard-root');
  const assets = window.KETURAH_TC_ASSETS || [];
  const meta = window.KETURAH_TC_META || {};
  if (!root || !assets.length) return;

  const trades = ['Electrical', 'Mechanical', 'Fire Fighting', 'Plumbing', 'Conveying'];
  const monthIndex = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const dateValue = (value) => {
    const [day, month, year] = value.split('-');
    return Date.UTC(Number(`20${year}`), monthIndex[month], Number(day));
  };
  const dateLabel = (value) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(dateValue(value));
  const money = (value) => `AED ${Number(value).toLocaleString('en-US')}`;
  const allRows = assets.flatMap((asset) => asset.systems.map(([trade, duration, start, finish, lateStart, lateFinish, cost, float]) => ({
    asset: asset.name, region: asset.region, trade, duration, start, finish, lateStart, lateFinish, cost, float
  })));
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const scheduleMonthKeys = (() => {
    const timestamps = allRows.map((row) => dateValue(row.finish)).sort((a, b) => a - b);
    if (!timestamps.length) return [];
    const first = new Date(timestamps[0]);
    const last = new Date(timestamps[timestamps.length - 1]);
    const keys = [];
    for (let year = first.getUTCFullYear(), month = first.getUTCMonth(); year < last.getUTCFullYear() || (year === last.getUTCFullYear() && month <= last.getUTCMonth()); month += 1) {
      if (month === 12) { year += 1; month = 0; }
      keys.push(`${year}-${String(month + 1).padStart(2, '0')}`);
    }
    return keys;
  })();
  const monthKey = (value) => {
    const date = new Date(dateValue(value));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const state = { region: 'All', asset: 'All', trade: 'All', query: '', sort: 'start', direction: 1, page: 0 };
  const pageSize = 15;

  root.innerHTML = `
    <header class="tc-hero">
      <div>
        <p class="tc-kicker">Keturah Resort · Rev 09 · testing &amp; commissioning</p>
        <h2 class="tc-title">The commissioning <span>runway</span></h2>
        <p class="tc-lede">A live, filterable view of system testing across the Mansions, Plot 16 and Plot 14 workfronts. Track baseline and late dates, budget, and float across all five building systems.</p>
      </div>
      <div class="tc-revision">DD · 26 NOV 2026</div>
    </header>

    <section class="tc-metrics" id="tc-metrics" aria-label="Testing and commissioning summary"></section>
    <div id="tc-chart-mount"></div>

    <section class="tc-panel" aria-labelledby="tc-timeline-title">
      <div class="tc-section-head">
        <div>
          <p class="tc-section-kicker">Portfolio rhythm</p>
          <h3 id="tc-timeline-title">Five systems. One coordinated runway.</h3>
          <p class="tc-section-copy">Each bar spans the earliest baseline start to the latest baseline finish in the current scope. Select a trade to focus the register below.</p>
        </div>
        <div class="tc-window-chip"><span>PROGRAMME WINDOW</span><strong>10 Nov 2027 — 24 Nov 2028</strong></div>
      </div>
      <div class="tc-timeline" id="tc-timeline" aria-label="Baseline commissioning date ranges by system"></div>
      <div class="tc-axis" aria-hidden="true"><span>Nov 2027</span><span>Feb 2028</span><span>May 2028</span><span>Aug 2028</span><span>Nov 2028</span><span>Dec 2028</span></div>
    </section>

    <section class="tc-panel tc-controls-panel" aria-labelledby="tc-scope-title">
      <div class="tc-section-head tc-scope-head">
        <div><p class="tc-section-kicker">Workfront selector</p><h3 id="tc-scope-title">Choose your scope</h3></div>
        <button type="button" class="tc-reset" id="tc-reset">Reset view</button>
      </div>
      <div class="tc-zone-switch" role="group" aria-label="Filter by project zone" id="tc-zone-switch"></div>
      <div class="tc-filter-row">
        <div class="tc-field"><label for="tc-asset-select">Asset</label><select id="tc-asset-select"></select></div>
        <div class="tc-field tc-search-field"><label for="tc-search">Search register</label><input id="tc-search" type="search" placeholder="Asset or system name" autocomplete="off"></div>
        <button type="button" class="tc-export" id="tc-export">Export filtered CSV</button>
      </div>
      <div class="tc-trade-filters" id="tc-trade-filters" role="group" aria-label="Filter by building system"></div>
      <div class="tc-asset-focus" id="tc-asset-focus" hidden></div>
    </section>

    <section class="tc-panel" aria-labelledby="tc-register-title">
      <div class="tc-section-head tc-register-head">
        <div><p class="tc-section-kicker">Detailed schedule · 100 system activities</p><h3 id="tc-register-title">Commissioning register</h3><p class="tc-section-copy">Use the column headers to sort. Total float is shown from the source programme.</p></div>
        <div class="tc-count" id="tc-count" role="status" aria-live="polite"></div>
      </div>
      <div class="tc-table-wrap">
        <table class="tc-table">
          <thead><tr>
            <th scope="col"><button type="button" data-sort="asset">Asset</button></th>
            <th scope="col"><button type="button" data-sort="trade">System</button></th>
            <th scope="col"><button type="button" data-sort="duration">Duration</button></th>
            <th scope="col"><button type="button" data-sort="start">BL start</button></th>
            <th scope="col"><button type="button" data-sort="finish">BL finish</button></th>
            <th scope="col"><button type="button" data-sort="lateStart">Late start</button></th>
            <th scope="col"><button type="button" data-sort="lateFinish">Late finish</button></th>
            <th scope="col"><button type="button" data-sort="float">Float</button></th>
            <th scope="col"><button type="button" data-sort="cost">Budget (AED)</button></th>
          </tr></thead>
          <tbody id="tc-rows"></tbody>
        </table>
        <div class="tc-empty" id="tc-empty" role="status" hidden>No commissioning activities match these filters.</div>
      </div>
      <div class="tc-pagination"><span id="tc-page-label"></span><div><button type="button" class="tc-page-button" id="tc-prev">Previous</button><button type="button" class="tc-page-button" id="tc-next">Next</button></div></div>
    </section>
    <p class="tc-source"><strong>Source:</strong> ${meta.source}. The programme-level T&amp;C roll-up is AED 17,800,825; the detailed system-line total is AED 17,800,824 (AED 1 below the parent roll-up). All displayed values are retained from their source rows.</p>
  `;

  const zoneSwitch = root.querySelector('#tc-zone-switch');
  const assetSelect = root.querySelector('#tc-asset-select');
  const searchInput = root.querySelector('#tc-search');
  const tradeFilters = root.querySelector('#tc-trade-filters');
  const metrics = root.querySelector('#tc-metrics');
  const chartMount = root.querySelector('#tc-chart-mount');
  const timeline = root.querySelector('#tc-timeline');
  const tableBody = root.querySelector('#tc-rows');
  const emptyState = root.querySelector('#tc-empty');
  const countLabel = root.querySelector('#tc-count');
  const pageLabel = root.querySelector('#tc-page-label');
  const previousButton = root.querySelector('#tc-prev');
  const nextButton = root.querySelector('#tc-next');
  const assetFocus = root.querySelector('#tc-asset-focus');
  const searchTerms = (row) => `${row.asset} ${row.region} ${row.trade}`.toLowerCase();

  function zoneAssets() {
    return assets.filter((asset) => state.region === 'All' || asset.region === state.region);
  }

  function syncAssetOptions() {
    const options = zoneAssets();
    if (state.asset !== 'All' && !options.some((asset) => asset.name === state.asset)) state.asset = 'All';
    assetSelect.innerHTML = `<option value="All">All assets in zone</option>${options.map((asset) => `<option value="${asset.name}">${asset.name}</option>`).join('')}`;
    assetSelect.value = state.asset;
  }

  function baseRows() {
    const query = state.query.trim().toLowerCase();
    return allRows.filter((row) => {
      const matchesRegion = state.region === 'All' || row.region === state.region;
      const matchesAsset = state.asset === 'All' || row.asset === state.asset;
      const matchesQuery = !query || searchTerms(row).includes(query);
      return matchesRegion && matchesAsset && matchesQuery;
    });
  }

  function visibleRows() {
    return baseRows().filter((row) => state.trade === 'All' || row.trade === state.trade);
  }

  function renderZones() {
    const zones = [
      { name: 'All', label: 'All workfronts' },
      { name: 'Mansions', label: 'Mansions' },
      { name: 'Plot 16', label: 'Plot 16' },
      { name: 'Plot 14', label: 'Plot 14' }
    ];
    zoneSwitch.innerHTML = zones.map((zone) => {
      const count = assets.filter((asset) => zone.name === 'All' || asset.region === zone.name).length;
      return `<button type="button" class="tc-zone-button" data-region="${zone.name}" aria-pressed="${state.region === zone.name}"><span>${zone.label}</span><strong>${count} assets</strong></button>`;
    }).join('');
    zoneSwitch.querySelectorAll('[data-region]').forEach((button) => button.addEventListener('click', () => {
      state.region = button.dataset.region;
      state.asset = 'All';
      state.page = 0;
      syncAssetOptions();
      render();
    }));
  }

  function renderMetrics(rows) {
    const scopedAssets = new Set(rows.map((row) => row.asset));
    const tightest = rows.reduce((best, row) => !best || row.float < best.float ? row : best, null);
    const earliest = rows.reduce((value, row) => !value || dateValue(row.start) < dateValue(value) ? row.start : value, null);
    const latest = rows.reduce((value, row) => !value || dateValue(row.finish) > dateValue(value) ? row.finish : value, null);
    metrics.innerHTML = `
      <article class="tc-metric"><span>Programme T&amp;C budget</span><strong>${money(meta.programmeCost)}</strong><small>Source roll-up · AED</small></article>
      <article class="tc-metric"><span>Assets in view</span><strong>${scopedAssets.size}<i> / 20</i></strong><small>12 villas · 2 Plot 16 · 6 Plot 14</small></article>
      <article class="tc-metric"><span>System activities</span><strong>${rows.length}<i> / 100</i></strong><small>${earliest && latest ? `${dateLabel(earliest)} — ${dateLabel(latest)}` : 'No activities in this view'}</small></article>
      <article class="tc-metric tc-metric-watch"><span>Lowest total float</span><strong>${tightest ? `${tightest.float}<i> ${tightest.float === 1 ? 'day' : 'days'}</i>` : '—'}</strong><small>${tightest ? `${tightest.asset} · ${tightest.trade}` : 'No matching system'}</small></article>
    `;
  }

  function renderTimeline(rows) {
    const startDomain = Date.UTC(2027, 10, 1);
    const endDomain = Date.UTC(2028, 11, 31);
    timeline.innerHTML = trades.map((trade) => {
      const matches = rows.filter((row) => row.trade === trade);
      if (!matches.length) return `<div class="tc-track tc-track-empty"><span class="tc-track-name">${trade}</span><span class="tc-track-empty-label">No matching activity</span></div>`;
      const start = matches.reduce((earliest, row) => Math.min(earliest, dateValue(row.start)), Infinity);
      const finish = matches.reduce((latest, row) => Math.max(latest, dateValue(row.finish)), -Infinity);
      const left = Math.max(0, ((start - startDomain) / (endDomain - startDomain)) * 100);
      const right = Math.min(100, ((finish - startDomain) / (endDomain - startDomain)) * 100);
      const width = Math.max(1.5, right - left);
      const tightest = matches.reduce((best, row) => Math.min(best, row.float), Infinity);
      const timestampLabel = (timestamp) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(timestamp);
      const startText = timestampLabel(start);
      const finishText = timestampLabel(finish);
      return `<button type="button" class="tc-track tc-track-button ${state.trade === trade ? 'is-selected' : ''}" data-track-trade="${trade}" aria-label="Filter ${trade}: ${startText} to ${finishText}; lowest float ${tightest} ${tightest === 1 ? 'day' : 'days'}">
        <span class="tc-track-name">${trade}</span><span class="tc-track-lane"><span class="tc-track-bar ${trade === 'Conveying' ? 'tc-track-bar-gold' : ''}" style="--tc-left:${left}%;--tc-width:${width}%"></span></span><span class="tc-track-meta">${matches.length} scopes <i>·</i> ${tightest}d min float</span>
      </button>`;
    }).join('');
    timeline.querySelectorAll('[data-track-trade]').forEach((button) => button.addEventListener('click', () => {
      state.trade = state.trade === button.dataset.trackTrade ? 'All' : button.dataset.trackTrade;
      state.page = 0;
      render();
    }));
  }

  function renderTradeFilters(rows) {
    tradeFilters.innerHTML = [
      { name: 'All', label: 'All systems' },
      ...trades.map((name) => ({ name, label: name }))
    ].map((trade) => {
      const matches = trade.name === 'All' ? rows : rows.filter((row) => row.trade === trade.name);
      const minFloat = matches.length ? Math.min(...matches.map((row) => row.float)) : null;
      return `<button type="button" class="tc-trade-button ${state.trade === trade.name ? 'is-active' : ''}" data-trade="${trade.name}" aria-pressed="${state.trade === trade.name}"><span>${trade.label}</span><strong>${matches.length}</strong><small>${minFloat === null ? 'No scopes' : `min float ${minFloat}d`}</small></button>`;
    }).join('');
    tradeFilters.querySelectorAll('[data-trade]').forEach((button) => button.addEventListener('click', () => {
      state.trade = button.dataset.trade;
      state.page = 0;
      render();
    }));
  }

  function renderAssetFocus() {
    const asset = assets.find((item) => item.name === state.asset);
    if (!asset) {
      assetFocus.hidden = true;
      assetFocus.innerHTML = '';
      return;
    }
    const summary = asset.summary;
    assetFocus.hidden = false;
    assetFocus.innerHTML = `<div><span class="tc-focus-kicker">Selected package · ${asset.region}</span><strong>${asset.name}</strong></div><span>${summary.duration} days</span><span>${dateLabel(summary.start)} — ${dateLabel(summary.finish)}</span><span>Late finish · ${dateLabel(summary.lateFinish)}</span><span>${money(summary.cost)} · ${summary.float}d total float</span>`;
  }

  function sortRows(rows) {
    return [...rows].sort((a, b) => {
      const first = a[state.sort];
      const second = b[state.sort];
      const comparison = typeof first === 'number' ? first - second : state.sort === 'start' || state.sort === 'finish' || state.sort === 'lateStart' || state.sort === 'lateFinish' ? dateValue(first) - dateValue(second) : String(first).localeCompare(String(second));
      return comparison * state.direction;
    });
  }

  function renderRegister(rows) {
    const sorted = sortRows(rows);
    const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
    state.page = Math.min(state.page, pageCount - 1);
    const firstIndex = state.page * pageSize;
    const pageRows = sorted.slice(firstIndex, firstIndex + pageSize);
    tableBody.innerHTML = pageRows.map((row) => `<tr>
      <td><span class="tc-row-asset">${row.asset}</span><small class="tc-row-region">${row.region}</small></td>
      <td><span class="tc-system-tag ${row.trade === 'Conveying' ? 'tc-system-tag-gold' : ''}">${row.trade}</span></td>
      <td>${row.duration} d</td><td>${dateLabel(row.start)}</td><td>${dateLabel(row.finish)}</td><td>${dateLabel(row.lateStart)}</td><td>${dateLabel(row.lateFinish)}</td>
      <td><span class="tc-float ${row.float <= 15 ? 'tc-float-tight' : ''}">${row.float} d</span></td><td class="tc-cost">${money(row.cost)}</td>
    </tr>`).join('');
    emptyState.hidden = sorted.length > 0;
    const firstShown = sorted.length ? firstIndex + 1 : 0;
    const lastShown = Math.min(firstIndex + pageSize, sorted.length);
    const assetCount = new Set(sorted.map((row) => row.asset)).size;
    countLabel.textContent = `${sorted.length} activities · ${assetCount} ${assetCount === 1 ? 'asset' : 'assets'}`;
    pageLabel.textContent = sorted.length ? `Showing ${firstShown}–${lastShown} of ${sorted.length}` : 'No results';
    previousButton.disabled = state.page === 0;
    nextButton.disabled = state.page >= pageCount - 1;
  }

  function render() {
    const base = baseRows();
    const filtered = base.filter((row) => state.trade === 'All' || row.trade === state.trade);
    root.querySelectorAll('[data-region]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.region === state.region)));
    renderMetrics(filtered);
    const monthTotals = scheduleMonthKeys.map((key) => ({
      key,
      count: filtered.filter((row) => monthKey(row.finish) === key).length
    }));
    const maxMonth = Math.max(1, ...monthTotals.map((month) => month.count));
    const floatBands = [
      { key: 'critical', label: 'Critical · 0–5d', matches: (days) => days <= 5 },
      { key: 'watch', label: 'Watch · 6–30d', matches: (days) => days > 5 && days <= 30 },
      { key: 'buffer', label: 'Buffer · over 30d', matches: (days) => days > 30 }
    ].map((band) => ({
      ...band,
      count: filtered.filter((row) => band.matches(Number(row.float))).length
    }));
    const maxFloat = Math.max(1, ...floatBands.map((band) => band.count));
    chartMount.innerHTML = `
      <div class="charts" aria-label="Testing and commissioning schedule charts">
        <article class="chart-card">
          <div class="chart-heading"><p class="section-kicker">Finish profile</p><h2>Planned activity finishes by month</h2><p>Activity count by baseline finish month · updates with the selected scope.</p></div>
          <div class="month-chart" role="img" aria-label="Commissioning activity count by baseline finish month">${monthTotals.map((month) => `<div class="month-row"><span class="month-label">${monthNames[Number(month.key.slice(5)) - 1]} ${month.key.slice(2, 4)}</span><span class="bar-track"><span class="bar-fill" style="width:${month.count ? (month.count / maxMonth) * 100 : 0}%"></span></span><span class="month-count">${month.count}</span></div>`).join('')}</div>
          <div class="chart-legend"><span class="legend-item"><i class="legend-swatch"></i>Testing &amp; commissioning</span></div>
        </article>
        <article class="chart-card">
          <div class="chart-heading"><p class="section-kicker">Schedule exposure</p><h2>Float distribution</h2><p>Activities grouped by source total float; this is schedule buffer, not system status.</p></div>
          <div class="float-chart" role="img" aria-label="Commissioning activities by source total float band">${floatBands.map((band) => `<div class="float-row"><span class="float-name">${band.label}</span><span class="bar-track"><span class="float-fill ${band.key}" style="display:block;width:${band.count ? Math.max(2, (band.count / maxFloat) * 100) : 0}%"></span></span><strong class="float-value">${band.count}</strong></div>`).join('')}</div>
          <p class="chart-footnote">${filtered.length} activities in view · assets with ≤5d float are highlighted above.</p>
        </article>
      </div>
    `;
    renderTimeline(base);
    renderTradeFilters(base);
    renderAssetFocus();
    renderRegister(filtered);
  }

  assetSelect.addEventListener('change', () => { state.asset = assetSelect.value; state.page = 0; render(); });
  searchInput.addEventListener('input', () => { state.query = searchInput.value; state.page = 0; render(); });
  root.querySelector('#tc-reset').addEventListener('click', () => {
    state.region = 'All'; state.asset = 'All'; state.trade = 'All'; state.query = ''; state.sort = 'start'; state.direction = 1; state.page = 0;
    searchInput.value = '';
    syncAssetOptions(); renderZones(); render();
  });
  root.querySelector('#tc-export').addEventListener('click', () => {
    const headers = ['Asset', 'Zone', 'System', 'Duration (days)', 'Baseline start', 'Baseline finish', 'Late start', 'Late finish', 'Total float (days)', 'Budgeted cost (AED)'];
    const csvCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
    const csvRows = [headers, ...sortRows(visibleRows()).map((row) => [row.asset, row.region, row.trade, row.duration, row.start, row.finish, row.lateStart, row.lateFinish, row.float, row.cost])];
    const blob = new Blob(['\ufeff', csvRows.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'keturah-rev09-testing-commissioning.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  });
  root.querySelectorAll('[data-sort]').forEach((button) => button.addEventListener('click', () => {
    if (state.sort === button.dataset.sort) state.direction *= -1;
    else { state.sort = button.dataset.sort; state.direction = 1; }
    state.page = 0;
    render();
  }));
  previousButton.addEventListener('click', () => { state.page = Math.max(0, state.page - 1); renderRegister(visibleRows()); });
  nextButton.addEventListener('click', () => { state.page += 1; renderRegister(visibleRows()); });

  syncAssetOptions();
  renderZones();
  render();
})();
