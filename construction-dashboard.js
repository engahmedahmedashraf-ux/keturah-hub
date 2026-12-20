(() => {
  const PAGE_SIZE = 50;
  const MANSIONS = ['M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'M11', 'M12', 'M13'];
  const TRADE_LABELS = {
    BAC: 'Backfilling',
    DEW: 'Dewatering',
    EXT: 'External works',
    FI: 'Finishing',
    FIN: 'Finishing',
    GUN: 'Gunite',
    HAN: 'Handover',
    MEP: 'MEP works',
    MOB: 'Mobilization',
    RFT: 'Raft & foundations',
    STR: 'Structure',
  };
  let activitiesRequest;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

  const formatMoney = (value) => `AED ${Number(value).toLocaleString('en-US')}`;
  const formatDate = (value) => {
    if (!value) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));
  };

  function prepareActivities(records) {
    return records.map((item, index) => ({
      ...item,
      wbsMajor: getWbsGroup(item),
      wbsSub: getWbsSubgroup(item),
      wbsCode: getWbsCodePath(item),
      recordKey: String(index),
    })).sort((a, b) =>
      a.baselineStart.localeCompare(b.baselineStart) || a.id.localeCompare(b.id) || a.activity.localeCompare(b.activity)
    );
  }

  function loadActivities() {
    if (!activitiesRequest) {
      activitiesRequest = fetch('./construction-activities-m02-m13.json', { priority: 'low' })
        .then((response) => {
          if (!response.ok) throw new Error('Schedule data could not be loaded.');
          return response.json();
        })
        .then((payload) => {
          if (!Array.isArray(payload.activities)) throw new Error('Schedule data format is invalid.');
          return prepareActivities(payload.activities);
        })
        .catch((error) => {
          activitiesRequest = null;
          throw error;
        });
    }
    return activitiesRequest;
  }

  function getFloatClass(value) {
    if (value <= 30) return 'near';
    if (value <= 60) return 'watch';
    return 'comfortable';
  }

  function getTradeLabel(code) {
    return TRADE_LABELS[code] || code;
  }

  const WBS_GROUPS = {
    BAC: 'Concrete Structure Works',
    DEW: 'Concrete Structure Works',
    GUN: 'Concrete Structure Works',
    RFT: 'Concrete Structure Works',
    STR: 'Concrete Structure Works',
    FIN: 'Internal Finishing',
    FI: 'Internal Finishing',
    EXT: 'External Works',
    MEP: 'MEP Works',
    MOB: 'Mobilization & Site Setup',
    HAN: 'Testing, Commissioning & Handover',
  };

  function getWbsGroup(item) {
    return WBS_GROUPS[item.trade] || `${getTradeLabel(item.trade)} Works`;
  }

  function getWbsSubgroup(item) {
    const activity = item.activity.toLocaleLowerCase();
    const code = item.id.toLocaleUpperCase();

    if (item.trade === 'BAC') return 'Backfilling Works';
    if (item.trade === 'DEW') return 'Dewatering Works';
    if (item.trade === 'GUN') return 'Gunite Works';
    if (item.trade === 'RFT') {
      if (/sump|lift pit/.test(activity)) return 'Sumpit & Lift pit works';
      if (/raft/.test(activity)) return 'Raft Area works';
      return 'Raft Stage';
    }
    if (item.trade === 'STR') {
      if (/retaining wall/.test(activity)) return 'Retaining Wall & Remove the anchors';
      if (/core|shear wall/.test(activity)) return 'Core & Shear Wall';
      if (/columns|stair case/.test(activity)) return 'Columns & Stair Cases';
      if (/water tank|ramp wall/.test(activity)) return 'Water Tank Walls & Ramp Wall';
      if (/ground floor slab|gf - structure - beams and slab/.test(activity)) return 'Ground Floor Slab';
      if (/beams and slab|pt slab/.test(activity)) return 'Beams / PT Slab';
      return code.includes('.B1') ? 'Substructure Works' : 'Superstructure Works';
    }
    if (item.trade === 'FIN' || item.trade === 'FI') {
      const areas = [
        [/general area|general works|general -/, 'General Works'],
        [/dry area|dry areas/, 'Dry Areas'],
        [/wet area|wet areas|kitchen|powder room|laundry/, 'Wet Areas'],
        [/gym/, 'Gym Area'],
        [/lift lobby|corridor/, 'Lift Lobby & Corridor'],
        [/parking|carpark/, 'Parking Area'],
        [/sauna|steam|massage/, 'Sauna, Steam & Massage'],
        [/boh|back of house/, 'BOH'],
        [/storage/, 'Storage Rooms'],
        [/swimming pool|pool/, 'Swimming Pool'],
        [/technical area|service rm|service room/, 'Technical & Service Areas'],
        [/water tank|irrigation/, 'Water Tanks & Irrigation'],
        [/idf|security room/, 'IDF & Security Rooms'],
      ];
      return areas.find(([pattern]) => pattern.test(activity))?.[1]
        || (item.scope === 'General' ? 'General Works' : 'Other Internal Areas');
    }
    if (item.trade === 'EXT') {
      if (/interlock|paving|landscape|irrigation/.test(activity)) return 'External Site & Landscape Works';
      if (/chute/.test(activity)) return 'Garbage Chute Works';
      if (/shaft|riser/.test(activity)) return 'Service Risers';
      if (/pool/.test(activity)) return 'Swimming Pool Works';
      if (/lift|elevator/.test(activity)) return 'Lift Works';
      return 'External Works Package';
    }
    if (item.trade === 'HAN') return 'Testing & Commissioning Works';
    if (item.trade === 'MEP') return 'MEP Systems & Services';
    return getTradeLabel(item.trade);
  }

  function getWbsCodePath(item) {
    const segments = item.id.toLocaleUpperCase().split('.').slice(2).filter(Boolean);
    return segments.length ? segments.join(' · ') : `${item.trade} · no branch code`;
  }

  function renderMansionTabs(records) {
    const allCost = records.reduce((sum, item) => sum + item.costAED, 0);
    const choices = [{
      value: 'all',
      name: 'All Mansions',
      records,
      cost: allCost,
    }, ...MANSIONS.map((mansion) => {
      const mansionRecords = records.filter((item) => item.mansion === mansion);
      return {
        value: mansion,
        name: mansion,
        records: mansionRecords,
        cost: mansionRecords.reduce((sum, item) => sum + item.costAED, 0),
      };
    })];

    return choices.map((choice, index) => `
      <button class="construction-mansion-tab" type="button" data-mansion-filter="${choice.value}" aria-pressed="${index === 0}">
        <span class="construction-mansion-name">${choice.name}</span>
        <span class="construction-mansion-count">${choice.records.length.toLocaleString('en-US')} activities</span>
        <span class="construction-mansion-cost">${formatMoney(choice.cost)}</span>
      </button>
    `).join('');
  }

  function renderTradeOptions(records) {
    const trades = [...new Set(records.map((item) => item.trade))].sort((a, b) => a.localeCompare(b));
    return ['<option value="all">All work packages</option>', ...trades.map((trade) => `
      <option value="${escapeHtml(trade)}">${escapeHtml(trade)} · ${escapeHtml(getTradeLabel(trade))}</option>
    `)].join('');
  }

  function createDashboard(root, orderedRecords) {
    root.innerHTML = `
      <header class="construction-heading">
        <div>
          <p class="construction-kicker">Approved baseline · Rev-09</p>
          <h2 class="construction-title">Construction Activities</h2>
          <p class="construction-copy">Detailed construction register for Mansions 02–13, including baseline dates, late dates, total float and activity-level budget from both uploaded programmes.</p>
        </div>
        <span class="construction-batch-pill">M02–M13 · ${orderedRecords.length.toLocaleString('en-US')} activities</span>
      </header>
      <div class="construction-mansion-strip" role="group" aria-label="Filter by villa">
        ${renderMansionTabs(orderedRecords)}
      </div>
      <section class="construction-wbs-panel" aria-labelledby="constructionWbsTitle">
        <div class="construction-wbs-heading">
          <div>
            <p class="construction-kicker">Schedule hierarchy</p>
            <h3 class="construction-wbs-title" id="constructionWbsTitle">WBS path to activities</h3>
            <p class="construction-wbs-copy">Construction → Plots for Villas → Villa → WBS group → Sub-WBS → activity code → activity.</p>
          </div>
          <p class="construction-wbs-trail" id="constructionWbsTrail" aria-live="polite"></p>
        </div>
        <div class="construction-wbs-grid" role="group" aria-label="Filter by work breakdown structure">
          <div class="construction-filter"><label for="constructionWbsMajor">WBS Level 1</label><select id="constructionWbsMajor"><option value="all">All WBS groups</option></select></div>
          <div class="construction-filter"><label for="constructionWbsSub">WBS Level 2</label><select id="constructionWbsSub"><option value="all">All Sub-WBS groups</option></select></div>
          <div class="construction-filter"><label for="constructionWbsCode">WBS code branch</label><select id="constructionWbsCode"><option value="all">All WBS code branches</option></select></div>
          <div class="construction-filter"><label for="constructionWbsActivity">Activity leaf</label><select id="constructionWbsActivity"><option value="all">Choose a villa or WBS first</option></select></div>
        </div>
        <p class="construction-wbs-hint" id="constructionWbsHint">Choose a villa or narrow the WBS path to browse individual activities.</p>
      </section>
      <div class="construction-metric-grid" id="constructionMetrics" aria-label="Filtered activity summary"></div>
      <p class="phase-overview-note construction-source-note">Reconciliation: M02–M06 detailed rows total AED 346,131,714 vs source roll-up AED 345,972,520 (+AED 159,194); M07–M13 detailed rows total AED 485,702,284 vs source roll-up AED 485,722,001 (−AED 19,717). All source activity rows are preserved; no roll-up values were substituted.</p>
      <section class="construction-card" aria-labelledby="constructionRegisterTitle">
        <header class="construction-card-head">
          <div>
            <h3 class="construction-card-title" id="constructionRegisterTitle">Activity register</h3>
            <p class="construction-card-subtitle">Search by activity or ID. Date filters include activities overlapping the selected baseline window.</p>
          </div>
          <button class="construction-action" id="constructionExport" type="button">Export filtered CSV</button>
        </header>
        <div class="construction-filters">
          <div class="construction-filter"><label for="constructionSearch">Activity / ID</label><input id="constructionSearch" type="search" placeholder="Search activities…" autocomplete="off"></div>
          <div class="construction-filter"><label for="constructionScope">Scope</label><select id="constructionScope"><option value="all">All scopes</option><option value="General">General</option><option value="Plot-specific">Plot-specific</option></select></div>
          <div class="construction-filter"><label for="constructionTrade">Work package</label><select id="constructionTrade">${renderTradeOptions(orderedRecords)}</select></div>
          <div class="construction-filter"><label for="constructionFloat">Total float</label><select id="constructionFloat"><option value="all">All float ranges</option><option value="near">Near-critical · 0–30 days</option><option value="watch">Watch · 31–60 days</option><option value="comfortable">Over 60 days</option></select></div>
          <div class="construction-filter"><label for="constructionFrom">Baseline window from</label><input id="constructionFrom" type="date"></div>
          <div class="construction-filter"><label for="constructionTo">Baseline window to</label><input id="constructionTo" type="date"></div>
          <div class="construction-filter"><span class="construction-filter-label" aria-hidden="true">&nbsp;</span><button class="construction-action" id="constructionReset" type="button">Reset filters</button></div>
        </div>
        <div class="construction-results-line">
          <span id="constructionResultCount" aria-live="polite"></span>
          <span>Activity costs are summed from the visible detailed records.</span>
        </div>
        <div class="construction-table-wrap">
          <table class="construction-table">
            <caption>Construction activities for Mansions M02 through M13</caption>
            <thead><tr>
              <th scope="col">Activity ID</th><th scope="col">Activity</th><th scope="col">Mansion</th><th scope="col">Scope</th>
              <th scope="col">BL Start</th><th scope="col">BL Finish</th><th scope="col">Late Start</th><th scope="col">Late Finish</th>
              <th scope="col">Duration</th><th scope="col">Total Float</th><th scope="col">Budgeted Cost</th>
            </tr></thead>
            <tbody id="constructionRows"></tbody>
          </table>
        </div>
        <footer class="construction-pagination">
          <span class="construction-page-label" id="constructionPageLabel"></span>
          <div class="construction-page-controls">
            <button id="constructionPrevious" type="button" aria-label="Previous page">Previous</button>
            <span class="construction-page-label" id="constructionPageNumber" aria-live="polite"></span>
            <button id="constructionNext" type="button" aria-label="Next page">Next</button>
          </div>
        </footer>
      </section>
    `;

    const controls = {
      search: root.querySelector('#constructionSearch'),
      scope: root.querySelector('#constructionScope'),
      trade: root.querySelector('#constructionTrade'),
      float: root.querySelector('#constructionFloat'),
      wbsMajor: root.querySelector('#constructionWbsMajor'),
      wbsSub: root.querySelector('#constructionWbsSub'),
      wbsCode: root.querySelector('#constructionWbsCode'),
      wbsActivity: root.querySelector('#constructionWbsActivity'),
      wbsTrail: root.querySelector('#constructionWbsTrail'),
      wbsHint: root.querySelector('#constructionWbsHint'),
      from: root.querySelector('#constructionFrom'),
      to: root.querySelector('#constructionTo'),
      rows: root.querySelector('#constructionRows'),
      metrics: root.querySelector('#constructionMetrics'),
      resultCount: root.querySelector('#constructionResultCount'),
      pageLabel: root.querySelector('#constructionPageLabel'),
      pageNumber: root.querySelector('#constructionPageNumber'),
      previous: root.querySelector('#constructionPrevious'),
      next: root.querySelector('#constructionNext'),
    };
    let selectedMansion = 'all';
    let currentPage = 1;
    const wbsSelection = { major: 'all', sub: 'all', code: 'all', activity: 'all' };
    const wbsLevels = [
      { key: 'major', field: 'wbsMajor', control: controls.wbsMajor, allLabel: 'All WBS groups' },
      { key: 'sub', field: 'wbsSub', control: controls.wbsSub, allLabel: 'All Sub-WBS groups' },
      { key: 'code', field: 'wbsCode', control: controls.wbsCode, allLabel: 'All WBS code branches' },
    ];

    function updateWbsTrail() {
      const path = ['Construction', 'Plots for Villas', selectedMansion === 'all' ? 'All Villas' : `Villa ${selectedMansion.slice(1)}`];
      if (wbsSelection.major !== 'all') path.push(wbsSelection.major);
      if (wbsSelection.sub !== 'all') path.push(wbsSelection.sub);
      if (wbsSelection.code !== 'all') path.push(wbsSelection.code);
      if (wbsSelection.activity !== 'all') {
        const activity = orderedRecords.find((item) => item.recordKey === wbsSelection.activity);
        if (activity) path.push(activity.activity);
      }
      controls.wbsTrail.textContent = path.join('  /  ');
    }

    function updateWbsOptions() {
      let candidates = orderedRecords.filter((item) => selectedMansion === 'all' || item.mansion === selectedMansion);
      wbsLevels.forEach((level) => {
        const counts = new Map();
        candidates.forEach((item) => counts.set(item[level.field], (counts.get(item[level.field]) || 0) + 1));
        const options = [...counts.keys()].sort((a, b) => a.localeCompare(b));
        if (!options.includes(wbsSelection[level.key])) wbsSelection[level.key] = 'all';
        level.control.innerHTML = `<option value="all">${level.allLabel}</option>${options.map((value) => `
          <option value="${escapeHtml(value)}">${escapeHtml(value)} · ${counts.get(value).toLocaleString('en-US')}</option>
        `).join('')}`;
        level.control.value = wbsSelection[level.key];
        candidates = candidates.filter((item) => wbsSelection[level.key] === 'all' || item[level.field] === wbsSelection[level.key]);
      });

      const activityControl = controls.wbsActivity;
      const canListActivities = candidates.length > 0 && candidates.length <= 800;
      activityControl.disabled = !canListActivities;
      if (canListActivities) {
        if (!candidates.some((item) => item.recordKey === wbsSelection.activity)) wbsSelection.activity = 'all';
        activityControl.innerHTML = `<option value="all">All matching activities · ${candidates.length.toLocaleString('en-US')}</option>${candidates.map((item) => `
          <option value="${item.recordKey}">${escapeHtml(item.id)} — ${escapeHtml(item.activity)}</option>
        `).join('')}`;
        activityControl.value = wbsSelection.activity;
        controls.wbsHint.textContent = `${candidates.length.toLocaleString('en-US')} activities at this WBS path. Select a leaf activity to isolate it in the register.`;
      } else {
        wbsSelection.activity = 'all';
        activityControl.innerHTML = `<option value="all">${candidates.length > 800 ? 'Narrow the WBS path to list activities' : 'No activities in this branch'}</option>`;
        controls.wbsHint.textContent = candidates.length > 800
          ? `${candidates.length.toLocaleString('en-US')} activities match. Choose a villa or another WBS level to narrow the activity list.`
          : 'No activities match this WBS path.';
      }
      updateWbsTrail();
    }

    function getFilteredRecords() {
      const query = controls.search.value.trim().toLocaleLowerCase();
      const from = controls.from.value;
      const to = controls.to.value;
      return orderedRecords.filter((item) => {
        const searchable = `${item.id} ${item.activity} ${item.mansion} ${item.trade}`.toLocaleLowerCase();
        const matchesFloat = controls.float.value === 'all' || getFloatClass(item.totalFloatDays) === controls.float.value;
        return (selectedMansion === 'all' || item.mansion === selectedMansion)
          && (wbsSelection.major === 'all' || item.wbsMajor === wbsSelection.major)
          && (wbsSelection.sub === 'all' || item.wbsSub === wbsSelection.sub)
          && (wbsSelection.code === 'all' || item.wbsCode === wbsSelection.code)
          && (wbsSelection.activity === 'all' || item.recordKey === wbsSelection.activity)
          && (controls.scope.value === 'all' || item.scope === controls.scope.value)
          && (controls.trade.value === 'all' || item.trade === controls.trade.value)
          && (!query || searchable.includes(query))
          && matchesFloat
          && (!from || item.baselineFinish >= from)
          && (!to || item.baselineStart <= to);
      });
    }

    function renderMetrics(filtered) {
      const totalCost = filtered.reduce((sum, item) => sum + item.costAED, 0);
      const nearCritical = filtered.filter((item) => item.totalFloatDays <= 30).length;
      const firstStart = filtered.reduce((earliest, item) => item.baselineStart < earliest ? item.baselineStart : earliest, filtered[0]?.baselineStart || '');
      const lastFinish = filtered.reduce((latest, item) => item.baselineFinish > latest ? item.baselineFinish : latest, filtered[0]?.baselineFinish || '');
      const window = filtered.length ? `${formatDate(firstStart)} – ${formatDate(lastFinish)}` : '—';
      controls.metrics.innerHTML = `
        <article class="construction-metric"><span class="construction-metric-label">Activities in view</span><strong class="construction-metric-value">${filtered.length.toLocaleString('en-US')}</strong><span class="construction-metric-note">Filtered activity records</span></article>
        <article class="construction-metric"><span class="construction-metric-label">Listed activity cost</span><strong class="construction-metric-value">${formatMoney(totalCost)}</strong><span class="construction-metric-note">Sum of detailed rows in view</span></article>
        <article class="construction-metric"><span class="construction-metric-label">Near-critical · ≤30d float</span><strong class="construction-metric-value">${nearCritical.toLocaleString('en-US')}</strong><span class="construction-metric-note">Activities in the current selection</span></article>
        <article class="construction-metric"><span class="construction-metric-label">Baseline window</span><strong class="construction-metric-value">${window}</strong><span class="construction-metric-note">Earliest start to latest finish</span></article>
      `;
    }

    function renderRows() {
      const filtered = getFilteredRecords();
      const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      currentPage = Math.min(currentPage, pageCount);
      const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
      renderMetrics(filtered);
      controls.resultCount.textContent = `${filtered.length.toLocaleString('en-US')} activities · ${formatMoney(filtered.reduce((sum, item) => sum + item.costAED, 0))} in filtered activity costs`;
      controls.pageLabel.textContent = filtered.length
        ? `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filtered.length)} of ${filtered.length.toLocaleString('en-US')}`
        : 'No activities match the selected filters';
      controls.pageNumber.textContent = `Page ${currentPage} of ${pageCount}`;
      controls.previous.disabled = currentPage <= 1;
      controls.next.disabled = currentPage >= pageCount;
      controls.rows.innerHTML = pageRows.length ? pageRows.map((item) => `
        <tr>
          <td class="construction-id">${escapeHtml(item.id)}</td>
          <td class="construction-activity">${escapeHtml(item.activity)}</td>
          <td><span class="construction-scope-pill">${escapeHtml(item.mansion)}</span></td>
          <td><span class="construction-scope-pill ${item.scope === 'Plot-specific' ? 'plot' : ''}">${escapeHtml(item.scope)}</span></td>
          <td class="construction-date">${formatDate(item.baselineStart)}</td>
          <td class="construction-date">${formatDate(item.baselineFinish)}</td>
          <td class="construction-date">${formatDate(item.lateStart)}</td>
          <td class="construction-date">${formatDate(item.lateFinish)}</td>
          <td class="construction-number">${item.durationDays}d</td>
          <td><span class="construction-float-pill ${getFloatClass(item.totalFloatDays)}">${item.totalFloatDays}d</span></td>
          <td class="construction-cost">${formatMoney(item.costAED)}</td>
        </tr>
      `).join('') : '<tr><td class="construction-empty" colspan="11">No activities match these filters. Adjust or reset your filters.</td></tr>';
    }

    function exportCsv() {
      const headers = ['Activity ID', 'Activity', 'Mansion', 'WBS Level 1', 'WBS Level 2', 'WBS code branch', 'Scope', 'Work package', 'BL Start', 'BL Finish', 'Late Start', 'Late Finish', 'Duration (days)', 'Total Float (days)', 'Budgeted Cost (AED)'];
      const rows = getFilteredRecords().map((item) => [
        item.id, item.activity, item.mansion, item.wbsMajor, item.wbsSub, item.wbsCode, item.scope, item.trade,
        item.baselineStart, item.baselineFinish, item.lateStart, item.lateFinish,
        item.durationDays, item.totalFloatDays, item.costAED,
      ]);
      const csvCell = (value) => `"${String(value).replace(/"/g, '""')}"`;
      const content = `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'construction-m02-m13-filtered.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    [controls.search, controls.from, controls.to].forEach((control) => {
      control.addEventListener('input', () => { currentPage = 1; renderRows(); });
    });
    [controls.scope, controls.trade, controls.float].forEach((control) => {
      control.addEventListener('change', () => { currentPage = 1; renderRows(); });
    });
    wbsLevels.forEach((level, index) => {
      level.control.addEventListener('change', () => {
        wbsSelection[level.key] = level.control.value;
        wbsLevels.slice(index + 1).forEach((downstream) => { wbsSelection[downstream.key] = 'all'; });
        wbsSelection.activity = 'all';
        currentPage = 1;
        updateWbsOptions();
        renderRows();
      });
    });
    controls.wbsActivity.addEventListener('change', () => {
      wbsSelection.activity = controls.wbsActivity.value;
      currentPage = 1;
      updateWbsTrail();
      renderRows();
    });
    root.querySelectorAll('[data-mansion-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        selectedMansion = button.dataset.mansionFilter;
        Object.keys(wbsSelection).forEach((key) => { wbsSelection[key] = 'all'; });
        root.querySelectorAll('[data-mansion-filter]').forEach((tab) => {
          const isActive = tab.dataset.mansionFilter === selectedMansion;
          tab.classList.toggle('active', isActive);
          tab.setAttribute('aria-pressed', String(isActive));
        });
        currentPage = 1;
        updateWbsOptions();
        renderRows();
      });
    });
    controls.previous.addEventListener('click', () => { currentPage -= 1; renderRows(); });
    controls.next.addEventListener('click', () => { currentPage += 1; renderRows(); });
    root.querySelector('#constructionExport').addEventListener('click', exportCsv);
    root.querySelector('#constructionReset').addEventListener('click', () => {
      controls.search.value = '';
      controls.scope.value = 'all';
      controls.trade.value = 'all';
      controls.float.value = 'all';
      controls.from.value = '';
      controls.to.value = '';
      selectedMansion = 'all';
      Object.keys(wbsSelection).forEach((key) => { wbsSelection[key] = 'all'; });
      root.querySelectorAll('[data-mansion-filter]').forEach((tab, index) => {
        const isActive = index === 0;
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-pressed', String(isActive));
      });
      currentPage = 1;
      updateWbsOptions();
      renderRows();
    });
    updateWbsOptions();
    renderRows();
  }

  window.preloadConstructionActivities = () => loadActivities().catch(() => undefined);

  window.initConstructionTab = async function initConstructionTab() {
    const root = document.getElementById('constructionTabRoot');
    if (!root) return;
    try {
      const records = await loadActivities();
      if (!root.isConnected) return;
      createDashboard(root, records);
    } catch (error) {
      if (!root.isConnected) return;
      root.innerHTML = `
        <div class="construction-empty" role="alert">
          The M02–M13 activity schedule could not be loaded.
          <div><button class="construction-action construction-retry" id="constructionRetry" type="button">Retry loading schedule</button></div>
        </div>
      `;
      root.querySelector('#constructionRetry').addEventListener('click', window.initConstructionTab);
    }
  };

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(window.preloadConstructionActivities, { timeout: 1200 });
  } else {
    window.setTimeout(window.preloadConstructionActivities, 250);
  }
})();
