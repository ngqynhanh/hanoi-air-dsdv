/* Filter bar: city, aggregation, period, overlays, heatmap and threshold controls. */
import { S, YR } from '../state.js';
import { $, brush, cards, heat, insights, map, scatter, trend } from '../charts/index.js';
import { ALL_PARTS, draw } from './render.js';

$('#city').onchange = (e) => {
  S.c = e.target.value;
  draw(ALL_PARTS);
};

$('#agg').onchange = (e) => {
  S.agg = e.target.value;
  draw({ trend: true });
};

$('#yrs').onclick = (e) => {
  const y = e.target.dataset.y;
  if (!y || !YR[y]) return;
  S.yr = y;
  S.r = [...YR[y]];
  if (y !== 'all') S.calYr = Number(y);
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
};

$('#chips').onclick = (e) => {
  const n = e.target.dataset.t;
  if (!n || n === S.c) return;
  S.cmp.has(n) ? S.cmp.delete(n) : S.cmp.add(n);
  draw({ trend: true, map: true });
};

$('#hmMode').onclick = (e) => {
  const m = e.target.dataset.hm;
  if (!m || m === S.hmMode) return;
  S.hmMode = m;
  S.row = null;
  S.mon = null;
  draw({
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
};

$('#hmScale').onclick = (e) => {
  const m = e.target.dataset.hs;
  if (!m || m === S.hmScale) return;
  S.hmScale = m;
  draw({ heat: true });
};

$('#thrGroup').onclick = (e) => {
  const v = Number(e.target.dataset.thr);
  if (!v) return;
  S.thr.has(v) ? S.thr.delete(v) : S.thr.add(v);
  draw({ trend: true });
};
