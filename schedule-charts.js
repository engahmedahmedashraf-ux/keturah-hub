(() => {
  'use strict';

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const formatAED = (value) => `AED ${Number(value || 0).toLocaleString('en-US')}`;
  const formatCompactAED = (value) => {
    const amount = Number(value || 0);
    if (amount >= 1000000) return `AED ${(amount / 1000000).toFixed(1)}m`;
    if (amount >= 1000) return `AED ${(amount / 1000).toFixed(0)}k`;
    return `AED ${amount.toLocaleString('en-US')}`;
  };
  const safeColor = (value) => /^#[\da-f]{6}$/i.test(value || '') ? value : '#66a4ff';
  const niceStep = (value) => {
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
    const fraction = value / magnitude;
    return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * magnitude;
  };
  const wrapLabel = (label, maxLength) => {
    const words = String(label).split(/\s+/);
    const lines = [];
    let line = '';
    words.forEach((word) => {
      if (line && `${line} ${word}`.length > maxLength) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    });
    if (line) lines.push(line);
    return lines.slice(0, 2);
  };

  function renderBars(series, title) {
    const width = 900;
    const height = 270;
    const margin = { top: 18, right: 18, bottom: 66, left: 76 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const maximum = Math.max(0, ...series.map((item) => Number(item.value) || 0));
    const step = niceStep(maximum / 4);
    const upperBound = Math.max(step * 4, Math.ceil(maximum / step) * step);
    const tickCount = Math.ceil(upperBound / step);
    const slotWidth = plotWidth / Math.max(series.length, 1);
    const labelMax = series.length > 6 ? 12 : 16;
    const ticks = Array.from({ length: tickCount + 1 }, (_, index) => {
      const value = index * step;
      const y = margin.top + plotHeight - (value / upperBound) * plotHeight;
      return `<g><line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" class="schedule-chart-gridline"/><text x="${margin.left - 10}" y="${y + 4}" text-anchor="end" class="schedule-chart-axis-label">${escapeHtml(formatCompactAED(value).replace('AED ', ''))}</text></g>`;
    }).join('');
    const bars = series.map((item, index) => {
      const value = Math.max(0, Number(item.value) || 0);
      const barWidth = Math.min(54, slotWidth * 0.62);
      const x = margin.left + slotWidth * index + (slotWidth - barWidth) / 2;
      const barHeight = value ? Math.max(2, (value / upperBound) * plotHeight) : 0;
      const y = margin.top + plotHeight - barHeight;
      const color = safeColor(item.color);
      const labels = wrapLabel(item.label, labelMax);
      const labelY = height - margin.bottom + 18;
      const labelText = labels.map((line, lineIndex) => `<tspan x="${x + barWidth / 2}" dy="${lineIndex ? 13 : 0}">${escapeHtml(line)}</tspan>`).join('');
      return `<g class="schedule-chart-bar"><title>${escapeHtml(item.label)}: ${escapeHtml(formatAED(value))}</title><rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="4" fill="${color}" opacity=".94"/><text x="${x + barWidth / 2}" y="${labelY}" text-anchor="middle" class="schedule-chart-category">${labelText}</text></g>`;
    }).join('');
    const chartDescription = series.length
      ? series.map((item) => `${item.label}: ${formatAED(item.value)}`).join('; ')
      : 'No data in this view.';
    return `<svg class="schedule-bars-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(title)}. ${escapeHtml(chartDescription)}"><title>${escapeHtml(title)}</title><desc>${escapeHtml(chartDescription)}</desc>${ticks}${bars}</svg>`;
  }

  function renderDonut(series, title) {
    const width = 216;
    const center = 108;
    const radius = 70;
    const total = series.reduce((sum, item) => sum + Math.max(0, Number(item.value) || 0), 0);
    let offset = 0;
    const slices = series.filter((item) => Number(item.value) > 0).map((item) => {
      const share = (Number(item.value) / total) * 100;
      const currentOffset = offset;
      offset += share;
      return `<circle cx="${center}" cy="${center}" r="${radius}" pathLength="100" fill="none" stroke="${safeColor(item.color)}" stroke-width="27" stroke-dasharray="${share} ${100 - share}" stroke-dashoffset="${-currentOffset}"/>`;
    }).join('');
    const centerValue = total ? formatCompactAED(total) : 'AED 0';
    const chartDescription = series.length
      ? series.map((item) => `${item.label}: ${formatAED(item.value)}`).join('; ')
      : 'No data in this view.';
    const legend = series.map((item) => {
      const value = Math.max(0, Number(item.value) || 0);
      const percent = total ? `${((value / total) * 100).toFixed(1)}%` : '0%';
      return `<li class="schedule-chart-legend-item"><span class="schedule-chart-swatch" style="background:${safeColor(item.color)}" aria-hidden="true"></span><span class="schedule-chart-legend-label">${escapeHtml(item.label)}</span><span class="schedule-chart-legend-value">${escapeHtml(formatAED(value))}<small>${percent}</small></span></li>`;
    }).join('');
    return `<div class="schedule-donut-layout"><div class="schedule-donut-visual"><svg class="schedule-donut-svg" viewBox="0 0 ${width} ${width}" role="img" aria-label="${escapeHtml(title)}. ${escapeHtml(chartDescription)}"><title>${escapeHtml(title)}</title><desc>${escapeHtml(chartDescription)}</desc><circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="var(--schedule-chart-track)" stroke-width="27"/><g transform="rotate(-90 ${center} ${center})">${slices}</g><text x="${center}" y="${center - 2}" text-anchor="middle" class="schedule-donut-total">${escapeHtml(centerValue)}</text><text x="${center}" y="${center + 17}" text-anchor="middle" class="schedule-donut-caption">TOTAL</text></svg></div><ul class="schedule-chart-legend">${legend || '<li class="schedule-chart-legend-empty">No data in this view.</li>'}</ul></div>`;
  }

  window.renderScheduleCharts = function renderScheduleCharts(mount, config) {
    if (!mount) return;
    const barSeries = config.barSeries || [];
    const donutSeries = config.donutSeries || [];
    mount.innerHTML = `<section class="schedule-chart-grid" aria-label="${escapeHtml(config.ariaLabel || 'Schedule budget charts')}">
      <figure class="schedule-chart-card schedule-chart-card-bars"><figcaption class="schedule-chart-heading"><span class="schedule-chart-eyebrow">Budget profile</span><h3>${escapeHtml(config.barTitle)}</h3><p>${escapeHtml(config.barDescription)}</p></figcaption><div class="schedule-chart-plot">${renderBars(barSeries, config.barTitle)}</div></figure>
      <figure class="schedule-chart-card schedule-chart-card-donut"><figcaption class="schedule-chart-heading"><span class="schedule-chart-eyebrow">Cost composition</span><h3>${escapeHtml(config.donutTitle)}</h3><p>${escapeHtml(config.donutDescription)}</p></figcaption>${renderDonut(donutSeries, config.donutTitle)}</figure>
    </section>`;
  };
})();
