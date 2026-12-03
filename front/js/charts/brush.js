import { DB } from '../data.js';
import { S } from '../state.js';
import { $ } from './shared.js';

/* ============================================================================
   F2: Brushable timeline strip (supports dragging handles AND panning window)
   ============================================================================ */
export function brush() {
  const svg = $('#brush');
  if (!svg || !DB.days) return;

  const W = 680;
  const H = 40;
  const padL = 8;
  const padR = 8;
  const plotW = W - padL - padR;

  const buckets = new Map();
  for (let d = 0; d < DB.days; d++) {
    const k = DB.meta[d].date.slice(0, 7);
    if (!buckets.has(k)) buckets.set(k, { sum: 0, obs: 0 });
    const v = DB.P[S.c][d];
    if (v === v) {
      const n = DB.O[S.c][d] || 24;
      buckets.get(k).sum += v * n;
      buckets.get(k).obs += n;
    }
  }
  const pts = [...buckets.values()].map((b, idx, arr) => ({
    v: b.obs ? b.sum / b.obs : NaN,
    x: padL + (arr.length > 1 ? (idx * plotW) / (arr.length - 1) : plotW / 2),
  }));

  const mx = Math.max(60, ...pts.map((p) => p.v).filter(Number.isFinite)) * 1.08;
  const xForDay = (d) => padL + (DB.days > 1 ? (d / (DB.days - 1)) * plotW : 0);
  const yForVal = (v) => H - 12 - (v / mx) * (H - 16);

  const linePts = pts.filter((p) => Number.isFinite(p.v)).map((p) => `${p.x.toFixed(1)},${yForVal(p.v).toFixed(1)}`);
  const areaPts = linePts.length
    ? `${padL},${H - 12} ${linePts.join(' ')} ${padL + plotW},${H - 12}`
    : '';

  const x0 = xForDay(S.r[0]);
  const x1 = xForDay(S.r[1]);

  const yrStarts = [];
  for (let d = 0; d < DB.days; d++) {
    if (d === 0 || DB.meta[d].y !== DB.meta[d - 1].y) {
      yrStarts.push({ y: DB.meta[d].y, x: xForDay(d) });
    }
  }

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML =
    `<rect x="${padL}" y="2" width="${plotW}" height="${H - 14}" fill="var(--surface-alt)" rx="3"/>` +
    (areaPts ? `<polygon points="${areaPts}" fill="var(--accent)" opacity="0.14"/>` : '') +
    (linePts.length > 1
      ? `<polyline fill="none" stroke="var(--accent)" stroke-width="1.4" points="${linePts.join(' ')}"/>`
      : '') +
    `<rect x="${padL}" y="2" width="${Math.max(0, x0 - padL)}" height="${H - 14}" fill="var(--bg)" opacity="0.72"/>` +
    `<rect x="${x1}" y="2" width="${Math.max(0, padL + plotW - x1)}" height="${H - 14}" fill="var(--bg)" opacity="0.72"/>` +
    `<rect data-handle="window" x="${x0}" y="2" width="${Math.max(6, x1 - x0)}" height="${H - 14}" fill="transparent" stroke="var(--accent)" stroke-width="1.5" style="cursor:grab"/>` +
    `<g class="brush-handle" data-handle="start" style="cursor:ew-resize">` +
      `<rect x="${x0 - 7}" y="0" width="14" height="${H - 10}" fill="transparent"/>` +
      `<rect x="${x0 - 2.5}" y="3" width="5" height="${H - 16}" rx="2" fill="var(--accent)"/>` +
    `</g>` +
    `<g class="brush-handle" data-handle="end" style="cursor:ew-resize">` +
      `<rect x="${x1 - 7}" y="0" width="14" height="${H - 10}" fill="transparent"/>` +
      `<rect x="${x1 - 2.5}" y="3" width="5" height="${H - 16}" rx="2" fill="var(--accent)"/>` +
    `</g>` +
    yrStarts
      .map((t) => `<text x="${t.x + 2}" y="${H - 1.5}" style="font-size:10px;fill:var(--muted)">${t.y}</text>`)
      .join('');
}
