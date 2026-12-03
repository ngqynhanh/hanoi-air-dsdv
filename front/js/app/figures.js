/* Cross-figure click/hover linking for trend, heatmap and calendar. */
import { DB } from '../data.js';
import { S } from '../state.js';
import { $, brush, cards, clearHeatCell, clearLinkedHighlights, heat, highlightCalDay, highlightHeatCell, highlightHeatmapMatch, insights, map, scatter, trend } from '../charts/index.js';
import { ALL_PARTS, draw } from './render.js';

// Trend zoom & label city select
$('#tr')?.addEventListener('airlens:zoom-range', (e) => {
  const { start, end } = e.detail;
  S.yr = 'custom';
  S.r = [start, end];
  if (S.agg === 'yearly') S.agg = 'monthly';
  else if (S.agg === 'monthly') S.agg = 'daily';
  draw({
    brush: true,
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
});

$('#tr')?.addEventListener('click', (e) => {
  const lbl = e.target.closest('.trend-label[data-c]');
  if (lbl) {
    S.c = lbl.dataset.c;
    draw(ALL_PARTS);
  }
});

// Heatmap click-to-filter + hover-link to Calendar
$('#hm').onclick = (e) => {
  const rowBtn = e.target.closest('[data-row-btn]');
  if (rowBtn) {
    const r = Number(rowBtn.dataset.rowBtn);
    if (S.hmMode === 'month') S.mon = S.mon === r ? null : r;
    else S.row = S.row === r ? null : r;
    draw({ heat: true, trend: true, cal: true, scatter: true, map: true, cards: true, insights: true });
    return;
  }
  const hourBtn = e.target.closest('[data-hour-btn]');
  if (hourBtn) {
    const h = Number(hourBtn.dataset.hourBtn);
    S.h = S.h === h ? null : h;
    draw({ heat: true, cards: true });
    return;
  }
  const cell = e.target.closest('[data-h]');
  if (!cell || cell.classList.contains('nodata')) return;
  const r = Number(cell.dataset.r);
  const h = Number(cell.dataset.h);
  const activeR = S.hmMode === 'month' ? S.mon : S.row;
  const same = activeR === r && S.h === h;
  if (S.hmMode === 'month') S.mon = same ? null : r;
  else S.row = same ? null : r;
  S.h = same ? null : h;
  draw({ heat: true, trend: true, cal: true, scatter: true, map: true, cards: true, insights: true });
};

$('#hm').addEventListener('pointerover', (e) => {
  const t = e.target.closest('[data-hm-hover]');
  if (t) highlightHeatmapMatch(Number(t.dataset.hmHover));
  const c = e.target.closest('.hm-cell');
  if (c && !c.classList.contains('nodata')) highlightHeatCell(Number(c.dataset.r), Number(c.dataset.h));
  else clearHeatCell();
});
$('#hm').addEventListener('pointerleave', () => {
  clearLinkedHighlights();
  clearHeatCell();
});

// Calendar year & click-to-zoom month (F11)
$('#calyr').onchange = (e) => {
  S.calYr = Number(e.target.value);
  draw({ cal: true });
};

$('#cal').addEventListener('pointerover', (e) => {
  const d = e.target.closest('.cal-day');
  if (d) highlightCalDay(d);
});
$('#cal').addEventListener('pointerleave', () => highlightCalDay(null));

$('#cal').onclick = (e) => {
  const t = e.target.closest('[data-cal-month]');
  if (!t || t.classList.contains('nodata')) return;
  const mo = Number(t.dataset.calMonth);
  const yr = S.calYr;
  let first = -1;
  let last = -1;
  for (let d = 0; d < DB.days; d++) {
    if (DB.meta[d].y === yr && DB.meta[d].m === mo) {
      if (first === -1) first = d;
      last = d;
    }
  }
  if (first !== -1) {
    S.yr = 'custom';
    S.r = [first, last];
    S.agg = 'daily';
    draw({
      brush: true,
      heat: true,
      trend: true,
      cal: true,
      scatter: true,
      map: true,
      cards: true,
      insights: true,
    });
  }
};
