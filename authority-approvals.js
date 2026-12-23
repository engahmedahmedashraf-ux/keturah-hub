(function () {
  'use strict';

  const data = window.AUTHORITY_APPROVALS_DATA;
  const authorityNames = {
    'Back-end Authority Approvals': 'Authority approvals package',
    'DEWA-Electricity': 'DEWA — Electricity',
    'DCD': 'DCD',
    'SIRA Approval': 'SIRA',
    'Road Department': 'Road Department',
    'Etisalat/ DU': 'Etisalat / DU',
    'DEWA -Water Supply': 'DEWA — Water Supply',
    'Sewerage': 'Sewerage',
    'DDA Approval': 'DDA',
  };

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);

  const formatAED = (value) => `AED ${Number(value || 0).toLocaleString('en-US')}`;

  const formatDate = (value) => {
    const match = String(value || '').match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/);
    if (!match) return '—';
    const months = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
    const month = months[match[2]];
    if (month === undefined) return escapeHtml(value);
    const date = new Date(Date.UTC(2000 + Number(match[3]), month, Number(match[1])));
    return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
  };

  const groupLabel = (asset) => asset.group === 'Villas' ? 'Villas' : asset.group;
  const assetLabel = (asset) => `${asset.asset} · ${groupLabel(asset)}`;
  const floatClass = (days) => days <= 10 ? 'is-critical' : days <= 30 ? 'is-watch' : 'is-available';
  const floatBadge = (days) => `<span class="authority-float ${floatClass(days)}">${Number(days).toLocaleString('en-US')} d</span>`;

  const tableEmpty = (message, columns) => `
    <tr><td colspan="${columns}" class="authority-empty-cell">${escapeHtml(message)}</td></tr>
  `;

  function assetRows(assets) {
    return assets.map((asset) => {
      const summary = asset.authoritySummary;
      return `
        <tr>
          <td><div class="authority-asset-name">${escapeHtml(asset.asset)}</div><span class="authority-group-chip">${escapeHtml(groupLabel(asset))}</span></td>
          <td class="authority-number">${asset.approvals.length}</td>
          <td class="authority-number"><strong>${formatAED(summary.budgetAED)}</strong></td>
          <td>${formatDate(summary.baselineFinish)}</td>
          <td>${formatDate(summary.lateFinish)}</td>
          <td>${floatBadge(summary.totalFloatDays)}</td>
          <td><button type="button" class="authority-open-button" data-authority-open="${escapeHtml(asset.assetId)}" aria-label="View authority approvals for ${escapeHtml(asset.asset)}">View approvals</button></td>
        </tr>
      `;
    }).join('');
  }

  function approvalRows(assets, searchTerm) {
    const query = searchTerm.trim().toLowerCase();
    const rows = assets.flatMap((asset) => {
      const includesAsset = query && assetLabel(asset).toLowerCase().includes(query);
      return asset.approvals
        .filter((item) => !query || includesAsset || (authorityNames[item.authority] || item.authority).toLowerCase().includes(query))
        .map((item) => ({ asset, item }));
    });
    return rows;
  }

  function approvalTableRows(rows, showAsset) {
    if (!rows.length) return tableEmpty('No authority activities match these filters.', showAsset ? 9 : 8);
    return rows.map(({ asset, item }) => `
      <tr>
        ${showAsset ? `<td><strong>${escapeHtml(asset.asset)}</strong><span class="authority-group-chip">${escapeHtml(groupLabel(asset))}</span></td>` : ''}
        <td><span class="authority-name">${escapeHtml(authorityNames[item.authority] || item.authority)}</span></td>
        <td class="authority-number">${Number(item.durationDays).toLocaleString('en-US')} d</td>
        <td>${formatDate(item.baselineStart)}</td>
        <td>${formatDate(item.baselineFinish)}</td>
        <td>${formatDate(item.lateStart)}</td>
        <td>${formatDate(item.lateFinish)}</td>
        <td class="authority-number">${formatAED(item.budgetAED)}</td>
        <td>${floatBadge(item.totalFloatDays)}</td>
      </tr>
    `).join('');
  }

  function summaryCards(items) {
    return `
      <div class="authority-summary-grid">
        ${items.map((item) => `
          <article class="authority-stat ${escapeHtml(item.tone || '')}">
            <span class="authority-stat-label">${escapeHtml(item.label)}</span>
            <strong class="authority-stat-value">${escapeHtml(item.value)}</strong>
            <span class="authority-stat-meta">${escapeHtml(item.meta)}</span>
          </article>
        `).join('')}
      </div>
    `;
  }

  window.initAuthorityApprovalsDashboard = function initAuthorityApprovalsDashboard(panel) {
    const root = panel?.querySelector('#authorityRegisterRoot');
    if (!root || root.dataset.initialized === 'true') return;

    if (!Array.isArray(data?.assets) || !data.assets.length) {
      root.innerHTML = '<p class="authority-empty">Authority schedule data could not be loaded.</p>';
      return;
    }

    const groupFilter = root.querySelector('#authorityGroupFilter');
    const assetFilter = root.querySelector('#authorityAssetFilter');
    const searchInput = root.querySelector('#authoritySearch');
    const exportButton = root.querySelector('#authorityExportCsv');
    const content = root.querySelector('#authorityRegisterContent');
    const sourceNote = root.querySelector('#authoritySourceNote');
    const datasetSummary = root.querySelector('#authorityDatasetSummary');
    const dataDate = root.querySelector('#authorityDataDate');
    if (!groupFilter || !assetFilter || !searchInput || !exportButton || !content || !sourceNote) return;

    const state = { group: 'ALL', assetId: 'ALL', search: '' };
    const assetById = new Map(data.assets.map((asset) => [asset.assetId, asset]));
    root.dataset.initialized = 'true';
    if (datasetSummary) datasetSummary.textContent = `${data.assets.length} assets · ${data.assets.reduce((count, asset) => count + asset.approvals.length, 0)} authority activities`;
    if (dataDate) dataDate.textContent = data.source.dataDate ? `Data date · ${formatDate(data.source.dataDate)}` : 'Source · Rev-09 PDF';

    sourceNote.innerHTML = `<strong>Source reconciliation:</strong> PDF program summary ${formatAED(data.programSummary.budgetAED)} · sum of ${data.assets.length} asset authority summaries ${formatAED(data.assetAuthorityBudgetAED)} · variance ${formatAED(Math.abs(data.sourceVarianceAED))}. Both source figures are retained without adjustment.`;

    const availableAssets = () => data.assets.filter((asset) => state.group === 'ALL' || asset.group === state.group);
    const authorityRows = data.assets.flatMap((asset) => asset.approvals.map((item) => ({ asset, item })));
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const sourceMonthKeys = (() => {
      const keys = [...new Set(authorityRows.map(({ item }) => formatISODate(item.baselineFinish).slice(0, 7)))].sort();
      if (!keys.length) return [];
      const [firstYear, firstMonth] = keys[0].split('-').map(Number);
      const [lastYear, lastMonth] = keys[keys.length - 1].split('-').map(Number);
      const months = [];
      for (let year = firstYear, month = firstMonth; year < lastYear || (year === lastYear && month <= lastMonth); month += 1) {
        if (month === 13) { year += 1; month = 1; }
        months.push(`${year}-${String(month).padStart(2, '0')}`);
      }
      return months;
    })();
    const floatBands = [
      { key: 'critical', label: 'Critical · 0–5d', matches: (days) => days <= 5 },
      { key: 'watch', label: 'Watch · 6–30d', matches: (days) => days > 5 && days <= 30 },
      { key: 'buffer', label: 'Buffer · over 30d', matches: (days) => days > 30 }
    ];

    const renderCharts = (assets, selectedAsset, chartMount) => {
      const rows = approvalRows(selectedAsset ? [selectedAsset] : assets, state.search);
      const monthTotals = sourceMonthKeys.map((key) => ({
        key,
        count: rows.filter(({ item }) => formatISODate(item.baselineFinish).slice(0, 7) === key).length
      }));
      const maxMonth = Math.max(1, ...monthTotals.map((month) => month.count));
      const bandRows = floatBands.map((band) => ({
        ...band,
        count: rows.filter(({ item }) => band.matches(Number(item.totalFloatDays))).length
      }));
      const maxFloat = Math.max(1, ...bandRows.map((band) => band.count));

      chartMount.innerHTML = `
        <div class="charts" aria-label="Authority approvals schedule charts">
          <article class="chart-card">
            <div class="chart-heading"><p class="section-kicker">Finish profile</p><h2>Planned approval finishes by month</h2><p>Activity count by baseline finish month · updates with the selected scope.</p></div>
            <div class="month-chart" role="img" aria-label="Authority approval activities by baseline finish month">${monthTotals.map((month) => `<div class="month-row"><span class="month-label">${monthNames[Number(month.key.slice(5)) - 1]} ${month.key.slice(2, 4)}</span><span class="bar-track"><span class="bar-fill" style="width:${month.count ? (month.count / maxMonth) * 100 : 0}%"></span></span><span class="month-count">${month.count}</span></div>`).join('')}</div>
            <div class="chart-legend"><span class="legend-item"><i class="legend-swatch"></i>Authority approvals</span></div>
          </article>
          <article class="chart-card">
            <div class="chart-heading"><p class="section-kicker">Schedule exposure</p><h2>Float distribution</h2><p>Activities grouped by source total float; this is schedule buffer, not approval status.</p></div>
            <div class="float-chart" role="img" aria-label="Authority approval activities by total float band">${bandRows.map((band) => `<div class="float-row"><span class="float-name">${band.label}</span><span class="bar-track"><span class="float-fill ${band.key}" style="display:block;width:${band.count ? Math.max(2, (band.count / maxFloat) * 100) : 0}%"></span></span><strong class="float-value">${band.count}</strong></div>`).join('')}</div>
            <p class="chart-footnote">${rows.length} approval activities in view · source floats are unchanged.</p>
          </article>
        </div>
      `;
    };

    const updateAssetOptions = () => {
      const assets = availableAssets();
      assetFilter.innerHTML = `<option value="ALL">All assets (${assets.length})</option>${assets.map((asset) => `<option value="${escapeHtml(asset.assetId)}">${escapeHtml(assetLabel(asset))}</option>`).join('')}`;
      if (state.assetId !== 'ALL' && !assets.some((asset) => asset.assetId === state.assetId)) state.assetId = 'ALL';
      assetFilter.value = state.assetId;
    };

    const visibleAssets = () => {
      const query = state.search.trim().toLowerCase();
      return availableAssets().filter((asset) => {
        if (state.assetId !== 'ALL' && asset.assetId !== state.assetId) return false;
        if (!query) return true;
        return assetLabel(asset).toLowerCase().includes(query) || asset.approvals.some((item) => (authorityNames[item.authority] || item.authority).toLowerCase().includes(query));
      });
    };

    const renderAllAssets = (assets) => {
      const budgetTotal = assets.reduce((total, asset) => total + asset.authoritySummary.budgetAED, 0);
      const activityTotal = assets.reduce((total, asset) => total + asset.approvals.length, 0);
      const tightestFloat = assets.length ? Math.min(...assets.map((asset) => asset.authoritySummary.totalFloatDays)) : 0;
      const latestLateFinish = assets.reduce((latest, asset) => {
        const current = asset.authoritySummary.lateFinish;
        return !latest || new Date(formatISODate(current)) > new Date(formatISODate(latest)) ? current : latest;
      }, '');
      content.innerHTML = `
        ${summaryCards([
          { label: 'Assets in view', value: assets.length.toLocaleString('en-US'), meta: 'Villa and plot buildings', tone: 'is-sky' },
          { label: 'Authority activities', value: activityTotal.toLocaleString('en-US'), meta: 'Eight schedule rows per asset', tone: 'is-gold' },
          { label: 'Asset summary budget', value: formatAED(budgetTotal), meta: 'Sum of asset-level approval rows', tone: 'is-emerald' },
          { label: 'Tightest asset float', value: `${tightestFloat} d`, meta: latestLateFinish ? `Latest late finish · ${formatDate(latestLateFinish)}` : 'No assets match these filters', tone: 'is-rose' },
        ])}
        <div id="authorityChartMount"></div>
        <section class="authority-panel" aria-labelledby="authority-assets-heading">
          <div class="authority-panel-heading"><div><h3 id="authority-assets-heading">Asset approval register</h3><p>Choose an asset to open its full authority schedule.</p></div><span class="authority-result-count">${assets.length} assets</span></div>
          <div class="authority-table-wrap"><table class="authority-table"><caption class="sr-only">Authority approval summary by asset</caption><thead><tr><th scope="col">Asset</th><th scope="col">Authorities</th><th scope="col">PDF budget</th><th scope="col">BL finish</th><th scope="col">Late finish</th><th scope="col">Total float</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${assets.length ? assetRows(assets) : tableEmpty('No assets match these filters.', 7)}</tbody></table></div>
        </section>
      `;
    };

    const renderAssetDetail = (asset) => {
      const query = state.search.trim().toLowerCase();
      const searchMatchesAsset = query && assetLabel(asset).toLowerCase().includes(query);
      const approvals = asset.approvals.filter((item) => !query || searchMatchesAsset || (authorityNames[item.authority] || item.authority).toLowerCase().includes(query));
      const summary = asset.authoritySummary;
      const contentRows = approvalTableRows(approvals.map((item) => ({ asset, item })), false);
      content.innerHTML = `
        <div class="authority-detail-heading"><div><span class="authority-group-chip">${escapeHtml(groupLabel(asset))}</span><h3>${escapeHtml(asset.asset)} — Authority Approvals</h3><p>Schedule-level values for this asset, transcribed from the supplied Rev-09 PDF.</p></div><span class="authority-result-count">${approvals.length} of ${asset.approvals.length} activities</span></div>
        ${summaryCards([
          { label: 'Authority package budget', value: formatAED(summary.budgetAED), meta: 'PDF authority summary row', tone: 'is-sky' },
          { label: 'Authority activities', value: asset.approvals.length.toLocaleString('en-US'), meta: 'Individual approval schedule rows', tone: 'is-gold' },
          { label: 'Baseline finish', value: formatDate(summary.baselineFinish), meta: `Baseline start · ${formatDate(summary.baselineStart)}`, tone: 'is-emerald' },
          { label: 'Total float', value: `${summary.totalFloatDays} d`, meta: `Late finish · ${formatDate(summary.lateFinish)}`, tone: 'is-rose' },
        ])}
        <div id="authorityChartMount"></div>
        <section class="authority-panel" aria-labelledby="authority-activities-heading">
          <div class="authority-panel-heading"><div><h3 id="authority-activities-heading">Authority schedule</h3><p>Original duration, baseline dates, late dates, budgeted cost and total float.</p></div><span class="authority-result-count">${approvals.length} rows</span></div>
          <div class="authority-table-wrap"><table class="authority-table authority-detail-table"><caption class="sr-only">Authority schedule for ${escapeHtml(asset.asset)}</caption><thead><tr><th scope="col">Authority</th><th scope="col">Duration</th><th scope="col">BL start</th><th scope="col">BL finish</th><th scope="col">Late start</th><th scope="col">Late finish</th><th scope="col">Budgeted cost</th><th scope="col">Total float</th></tr></thead><tbody>${contentRows}</tbody></table></div>
        </section>
        <p class="authority-detail-footnote">Asset package dates and totals are shown from the PDF summary row. Authority line-item costs remain as printed; they are not recalculated or adjusted.</p>
      `;
    };

    const render = () => {
      state.search = searchInput.value;
      const assets = visibleAssets();
      const selected = state.assetId === 'ALL' ? null : assetById.get(state.assetId);
      if (selected) renderAssetDetail(selected);
      else renderAllAssets(assets);
      renderCharts(assets, selected, content.querySelector('#authorityChartMount'));
    };

    groupFilter.addEventListener('change', () => {
      state.group = groupFilter.value;
      updateAssetOptions();
      render();
    });
    assetFilter.addEventListener('change', () => {
      state.assetId = assetFilter.value;
      render();
    });
    searchInput.addEventListener('input', render);
    content.addEventListener('click', (event) => {
      const button = event.target.closest('[data-authority-open]');
      if (!button) return;
      state.assetId = button.getAttribute('data-authority-open') || 'ALL';
      assetFilter.value = state.assetId;
      render();
      root.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    exportButton.addEventListener('click', () => {
      const assets = visibleAssets();
      const rows = approvalRows(assets, state.search);
      const header = ['Asset Group', 'Asset', 'Authority', 'Original Duration (days)', 'BL Start', 'BL Finish', 'Late Start', 'Late Finish', 'Budgeted Cost (AED)', 'Total Float (days)'];
      const csvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const csv = [header.map(csvValue).join(','), ...rows.map(({ asset, item }) => [groupLabel(asset), asset.asset, authorityNames[item.authority] || item.authority, item.durationDays, item.baselineStart, item.baselineFinish, item.lateStart, item.lateFinish, item.budgetAED, item.totalFloatDays].map(csvValue).join(','))].join('\r\n');
      const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'keturah-authority-approvals-rev09.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    function formatISODate(value) {
      const match = String(value || '').match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/);
      if (!match) return '';
      const months = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
      return `${2000 + Number(match[3])}-${months[match[2]] || '01'}-${match[1].padStart(2, '0')}`;
    }

    updateAssetOptions();
    render();
  };
})();
