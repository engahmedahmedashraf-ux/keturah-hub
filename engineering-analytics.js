(() => {
  const HEALTH_TIERS = [
    { key: 'critical', label: 'Critical (≤60d)', color: '#ef4444', test: value => value <= 60 },
    { key: 'moderate', label: 'Moderate (61–180d)', color: '#f59e0b', test: value => value > 60 && value <= 180 },
    { key: 'comfortable', label: 'Comfortable (>180d)', color: '#10b981', test: value => value > 180 },
  ];

  const formatAED = value => `AED ${Math.round(value).toLocaleString('en-US')}`;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function filterRows(rows, selectedTier, getFloat) {
    if (!selectedTier || selectedTier === 'all') return rows;
    const tier = HEALTH_TIERS.find(item => item.key === selectedTier);
    if (!tier) return rows;
    return rows.filter(row => {
      const value = Number(getFloat(row));
      return Number.isFinite(value) && tier.test(value);
    });
  }

  function groupRows(rows, getLabel, getValue) {
    const totals = new Map();
    rows.forEach(row => {
      const label = String(getLabel(row) || 'Unclassified');
      const value = Number(getValue(row));
      totals.set(label, (totals.get(label) || 0) + (Number.isFinite(value) ? value : 0));
    });
    return [...totals.entries()].sort((a, b) => b[1] - a[1]);
  }

  function renderBars(container, entries) {
    container.replaceChildren();
    if (!entries.length) {
      container.appendChild(element('p', 'ea-empty', 'No matching records for the current filters.'));
      return;
    }

    const maxValue = Math.max(...entries.map(([, value]) => value), 0);
    entries.forEach(([label, value]) => {
      const row = element('div', 'ea-bar-row');
      const name = element('span', 'ea-bar-label', label);
      name.title = label;
      const track = element('span', 'ea-bar-track');
      const fill = element('span', 'ea-bar-fill');
      fill.style.width = `${maxValue > 0 ? Math.max(1, (value / maxValue) * 100) : 0}%`;
      track.appendChild(fill);
      row.append(name, track, element('span', 'ea-bar-value', formatAED(value)));
      container.appendChild(row);
    });
  }

  function buildLayout(mount) {
    mount.classList.add('engineering-analytics');
    mount.innerHTML = `
      <div class="ea-heading">
        <div>
          <p class="ea-eyebrow">ENGINEERING ANALYTICS</p>
          <h2>Schedule insights</h2>
          <p class="ea-description">Charts use this tab’s own categories and reflect the active filters.</p>
        </div>
        <span class="ea-record-count" aria-live="polite"></span>
      </div>
      <div class="ea-chart-grid">
        <section class="ea-card" aria-labelledby="ea-category-title">
          <h3 id="ea-category-title">Budget by Category (AED)</h3>
          <div class="ea-bars" data-ea-categories></div>
        </section>
        <section class="ea-card" aria-labelledby="ea-assets-title">
          <h3 id="ea-assets-title">Top Assets by Budget (AED)</h3>
          <div class="ea-bars" data-ea-assets></div>
        </section>
        <section class="ea-card" aria-labelledby="ea-health-title">
          <h3 id="ea-health-title">Float Health Distribution</h3>
          <div class="ea-health-content">
            <div class="ea-donut" data-ea-donut role="img" aria-label="Float health distribution"></div>
            <ul class="ea-legend" data-ea-legend></ul>
          </div>
        </section>
      </div>`;
  }

  function render(mount, rows, fields) {
    if (!mount || !fields) return;
    if (!mount.querySelector('[data-ea-categories]')) buildLayout(mount);

    const categoryTitle = fields.categoryTitle || 'Budget by Category (AED)';
    mount.querySelector('#ea-category-title').textContent = categoryTitle;
    mount.querySelector('[data-ea-categories]').setAttribute('aria-label', categoryTitle);
    mount.querySelector('.ea-record-count').textContent = `${rows.length.toLocaleString('en-US')} visible records`;
    const categories = groupRows(rows, fields.category, fields.cost);
    const assets = groupRows(rows, fields.asset, fields.cost).slice(0, 8);
    renderBars(mount.querySelector('[data-ea-categories]'), categories);
    renderBars(mount.querySelector('[data-ea-assets]'), assets);

    const counts = HEALTH_TIERS.map(tier => ({
      ...tier,
      count: rows.reduce((total, row) => {
        const value = Number(fields.float(row));
        return total + (Number.isFinite(value) && tier.test(value) ? 1 : 0);
      }, 0),
    }));
    const total = counts.reduce((sum, item) => sum + item.count, 0);
    let degrees = 0;
    const stops = counts.map(item => {
      const end = degrees + (total ? (item.count / total) * 360 : 0);
      const stop = `${item.color} ${degrees}deg ${end}deg`;
      degrees = end;
      return stop;
    });

    const donut = mount.querySelector('[data-ea-donut]');
    donut.style.background = total ? `conic-gradient(${stops.join(', ')})` : 'var(--ea-empty, #26334d)';
    donut.setAttribute('aria-label', `Float health distribution across ${total} records`);

    const legend = mount.querySelector('[data-ea-legend]');
    legend.replaceChildren();
    counts.forEach(item => {
      const entry = element('li', 'ea-legend-item');
      const swatch = element('span', 'ea-legend-swatch');
      swatch.style.backgroundColor = item.color;
      swatch.setAttribute('aria-hidden', 'true');
      entry.append(swatch, element('span', 'ea-legend-label', item.label), element('strong', 'ea-legend-count', item.count.toLocaleString('en-US')));
      legend.appendChild(entry);
    });
  }

  window.EngineeringAnalytics = { filterRows, render };
})();
