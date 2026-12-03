/* Weather: correlations, matrix, scatter and season filter. */
import { CONFIG } from '../config.js';
import { S } from '../state.js';
import { $, cards, clearLinkedHighlights, corr, heat, highlightCalendarKey, insights, map, scatter, trend } from '../charts/index.js';
import { draw } from './render.js';

// Correlations + Progressive 13x13 matrix + Weather Scatter + Season cross-filter
const wxKeys = new Set(CONFIG.WEATHER_DAILY.map((w) => w[0]));
$('#cv').onchange = (e) => {
  S.cv = e.target.value;
  if (wxKeys.has(S.cv)) S.wx = S.cv;
  draw({ corr: true, scatter: true });
};
$('#lv').onchange = (e) => {
  S.lv = e.target.value;
  draw({ corr: true });
};
$('#cm').onchange = (e) => {
  S.cm = e.target.value;
  draw({ corr: true, scatter: true, insights: true });
};
$('#toggleMatrix')?.addEventListener('click', () => {
  S.showMatrix = !S.showMatrix;
  draw({ corr: true });
});

const pickCorrVar = (e) => {
  const el = e.target.closest('[data-v]');
  if (!el) return;
  S.cv = el.dataset.v;
  if (wxKeys.has(S.cv)) S.wx = S.cv;
  draw({ corr: true, scatter: true });
};
$('#ch')?.addEventListener('click', pickCorrVar);
$('#rk').onclick = pickCorrVar;

$('#wxpills').onclick = (e) => {
  const btn = e.target.closest('[data-wx]');
  if (!btn) return;
  S.wx = btn.dataset.wx;
  draw({ corr: true, scatter: true });
};

$('#seasonPills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-season]');
  if (!btn) return;
  const se = btn.dataset.season;
  S.season = S.season === se ? null : se;
  if (S.season) S.hmMode = 'month';
  draw({
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
});

$('#sc')?.addEventListener('pointerover', (e) => {
  const pt = e.target.closest('[data-sc-date]');
  if (pt) highlightCalendarKey(pt.dataset.scDate);
});
$('#sc')?.addEventListener('pointerleave', clearLinkedHighlights);
