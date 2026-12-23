(() => {
  const root = document.getElementById('snagging-dashboard');
  const assets = window.KETURAH_SNAGGING_ASSETS || [];
  if (!root || !assets.length) return;

  const stages = ['Snagging', 'Desnagging', 'Handover'];
  const allRows = assets.flatMap((asset) => asset.stages.map(([stage, duration, start, finish, float, cost]) => ({
    asset: asset.asset, scope: asset.scope, stage, duration, start, finish, float, cost
  })));
  const controls = {
    scope: root.querySelector('#scope-filter'), asset: root.querySelector('#asset-filter'), stage: root.querySelector('#stage-filter'),
    float: root.querySelector('#float-filter'), from: root.querySelector('#from-filter'), to: root.querySelector('#to-filter'), search: root.querySelector('#search-filter')
  };
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const money = (value) => `AED ${Number(value).toLocaleString('en-US')}`;
  const dateLabel = (iso) => new Intl.DateTimeFormat('en-GB', {day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${iso}T00:00:00Z`));
  const floatBand = (value) => value <= 5 ? 'critical' : value <= 30 ? 'watch' : 'buffer';

  function syncAssets() {
    const scope = controls.scope.value;
    const available = assets.filter((asset) => scope === 'All' || asset.scope === scope);
    const previous = controls.asset.value;
    controls.asset.innerHTML = '<option value="All">All assets</option>' + available.map((asset) => `<option value="${asset.asset}">${asset.asset}</option>`).join('');
    controls.asset.value = available.some((asset) => asset.asset === previous) ? previous : 'All';
  }

  function filteredRows() {
    const query = controls.search.value.trim().toLowerCase();
    return allRows.filter((row) => {
      if (controls.scope.value !== 'All' && row.scope !== controls.scope.value) return false;
      if (controls.asset.value !== 'All' && row.asset !== controls.asset.value) return false;
      if (controls.stage.value !== 'All' && row.stage !== controls.stage.value) return false;
      if (controls.float.value !== 'All' && floatBand(row.float) !== controls.float.value) return false;
      if (controls.from.value && row.finish < controls.from.value) return false;
      if (controls.to.value && row.finish > controls.to.value) return false;
      if (query && !`${row.asset} ${row.scope} ${row.stage}`.toLowerCase().includes(query)) return false;
      return true;
    });
  }

  function renderMetrics(rows) {
    const visibleAssets = new Set(rows.map((row) => row.asset));
    const criticalAssets = new Set(rows.filter((row) => row.float <= 5).map((row) => row.asset));
    const finish = rows.reduce((latest, row) => row.finish > latest ? row.finish : latest, '');
    const metrics = [
      ['ASSETS IN VIEW', `${visibleAssets.size} <i>/ 20</i>`, '12 villas · 6 Plot 14 · 2 Plot 16', false],
      ['SCHEDULE ACTIVITIES', `${rows.length} <i>/ 60</i>`, 'Source baseline rows · active filters', false],
      ['TIGHT-FLOAT ASSETS', `${criticalAssets.size}`, 'Total float at or below 5 days', true],
      ['LATEST PLANNED FINISH', finish ? dateLabel(finish) : '—', finish ? 'Latest finish in current filters' : 'No matching activities', true]
    ];
    root.querySelector('#metrics').innerHTML = metrics.map(([label, value, note, watch]) => `<article class="metric"><span class="metric-label">${label}</span><strong class="metric-value ${watch ? 'is-watch' : ''}">${value}</strong><small class="metric-note">${note}</small></article>`).join('');
  }

  function renderCharts(rows) {
    const monthKeys = [];
    for (let year = 2028; year <= 2029; year += 1) {
      const startMonth = year === 2028 ? 4 : 0;
      const endMonth = year === 2029 ? 2 : 11;
      for (let month = startMonth; month <= endMonth; month += 1) monthKeys.push(`${year}-${String(month + 1).padStart(2,'0')}`);
    }
    const monthTotals = monthKeys.map((key) => {
      const matches = rows.filter((row) => row.finish.slice(0,7) === key);
      return {key, count: matches.length, handovers: matches.filter((row) => row.stage === 'Handover').length, inspections: matches.filter((row) => row.stage !== 'Handover').length};
    });
    const maxMonth = Math.max(1, ...monthTotals.map((month) => month.count));
    const bandRows = [
      {key:'critical',label:'Critical · 0–5d'}, {key:'watch',label:'Watch · 6–30d'}, {key:'buffer',label:'Buffer · over 30d'}
    ].map((band) => ({...band, count: rows.filter((row) => floatBand(row.float) === band.key).length}));
    const maxFloat = Math.max(1, ...bandRows.map((band) => band.count));
    root.querySelector('#charts').innerHTML = `
      <article class="chart-card">
        <div class="chart-heading"><p class="section-kicker">Finish profile</p><h2>Planned activity finishes by month</h2><p>Activity count by baseline finish month · updates with the selected scope.</p></div>
        <div class="month-chart" role="img" aria-label="Planned closeout activity finishes by month">${monthTotals.map((month) => `<div class="month-row"><span class="month-label">${monthNames[Number(month.key.slice(5))-1]} ${month.key.slice(2,4)}</span><span class="bar-track"><span class="bar-fill" style="width:${month.inspections ? (month.inspections/maxMonth)*100 : 0}%"></span><span class="bar-fill gold" style="width:${month.handovers ? (month.handovers/maxMonth)*100 : 0}%"></span></span><span class="month-count">${month.count}</span></div>`).join('')}</div>
        <div class="chart-legend"><span class="legend-item"><i class="legend-swatch"></i>Snagging / desnagging</span><span class="legend-item"><i class="legend-swatch gold"></i>Handover closeout</span></div>
      </article>
      <article class="chart-card">
        <div class="chart-heading"><p class="section-kicker">Schedule exposure</p><h2>Float distribution</h2><p>Activities grouped by source total float; this is schedule buffer, not snag severity.</p></div>
        <div class="float-chart" role="img" aria-label="Filtered activity total float distribution">${bandRows.map((band) => `<div class="float-row"><span class="float-name">${band.label}</span><span class="bar-track"><span class="float-fill ${band.key}" style="display:block;width:${band.count ? Math.max(2,(band.count/maxFloat)*100) : 0}%"></span></span><strong class="float-value">${band.count}</strong></div>`).join('')}</div>
        <p class="chart-footnote">${rows.length} activities in view · assets with ≤5d float are highlighted above.</p>
      </article>`;
  }

  function renderStageFlow(rows) {
    const flow = root.querySelector('#stage-flow');
    flow.innerHTML = stages.map((stage) => {
      const scoped = rows.filter((row) => row.stage === stage);
      const earliest = scoped.reduce((value, row) => !value || row.start < value ? row.start : value, '');
      const latest = scoped.reduce((value, row) => !value || row.finish > value ? row.finish : value, '');
      const selected = controls.stage.value === stage;
      const window = earliest ? `${dateLabel(earliest)} — ${dateLabel(latest)}` : 'No matching activities';
      const copy = stage === 'Snagging' ? 'Inspect, record and classify defects.' : stage === 'Desnagging' ? 'Rectify and re-inspect outstanding items.' : 'Complete closeout and release the asset.';
      return `<button type="button" class="stage-card" data-stage-pick="${stage}" aria-pressed="${selected}"><i class="stage-mark" aria-hidden="true"></i><span class="stage-copy"><strong>${stage}</strong><span>${copy}</span><small>${window} · ${scoped.length} activities</small></span></button>`;
    }).join('');
    flow.querySelectorAll('[data-stage-pick]').forEach((button) => button.addEventListener('click', () => {
      controls.stage.value = controls.stage.value === button.dataset.stagePick ? 'All' : button.dataset.stagePick;
      render();
    }));
  }

  function renderTable(rows) {
    const body = root.querySelector('#activity-rows');
    rows.sort((a,b) => a.finish.localeCompare(b.finish) || a.asset.localeCompare(b.asset) || stages.indexOf(a.stage)-stages.indexOf(b.stage));
    body.innerHTML = rows.map((row) => `<tr><td class="asset-name">${row.asset}</td><td>${row.scope}</td><td><span class="stage-tag ${row.stage === 'Handover' ? 'handover' : ''}">${row.stage}</span></td><td class="numeric">${row.duration} d</td><td>${dateLabel(row.start)}</td><td>${dateLabel(row.finish)}</td><td class="numeric float-value-cell ${floatBand(row.float)}">${row.float} d</td><td class="numeric">${money(row.cost)}</td></tr>`).join('');
    root.querySelector('#empty-state').hidden = rows.length > 0;
    root.querySelector('#result-count').textContent = `${rows.length} activities · ${new Set(rows.map((row) => row.asset)).size} assets`;
  }

  function render() {
    const rows = filteredRows();
    const total = rows.length;
    root.querySelector('#filter-summary').textContent = `Showing ${total} source activities across ${new Set(rows.map((row) => row.asset)).size} assets. Filters apply to the charts, stage windows and register.`;
    renderMetrics(rows);
    renderCharts(rows);
    renderStageFlow(rows);
    renderTable(rows);
  }

  controls.scope.addEventListener('change', () => { syncAssets(); render(); });
  [controls.asset, controls.stage, controls.float, controls.from, controls.to].forEach((control) => control.addEventListener('change', render));
  controls.search.addEventListener('input', render);
  root.querySelector('#reset-filters').addEventListener('click', () => {
    controls.scope.value = 'All'; controls.asset.value = 'All'; controls.stage.value = 'All'; controls.float.value = 'All';
    controls.from.value = ''; controls.to.value = ''; controls.search.value = '';
    syncAssets(); render();
  });
  root.querySelector('#export-csv').addEventListener('click', () => {
    const header = ['Asset','Workfront','Stage','Duration (days)','Baseline start','Baseline finish','Total float (days)','Budgeted cost (AED)'];
    const csvCell = (value) => `"${String(value).replaceAll('"','""')}"`;
    const csv = [header, ...filteredRows().map((row) => [row.asset,row.scope,row.stage,row.duration,row.start,row.finish,row.float,row.cost])].map((line) => line.map(csvCell).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    link.download = 'keturah-rev09-snagging-handover.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  });

  syncAssets();
  render();
})();
