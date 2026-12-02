import { CONFIG } from './config.js';
import { DB } from './data.js';
import { S } from './state.js';
import { DUR, EASE, cancelTween, fadeIn, flash, flip, lerp, reduced, setValue, tween } from './motion.js';

export const $ = (sel) => document.querySelector(sel);
export const f1 = (v) => v.toFixed(1);
export const fi = (v) => Math.round(v).toLocaleString('en-US');

export const DNAME = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DPL = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
export const MNAME = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const SEASONS = {
  Winter: { months: new Set([11, 0, 1]), label: 'Winter (Dec–Feb)', color: '#2b6cb0' },
  Spring: { months: new Set([2, 3, 4]), label: 'Spring (Mar–May)', color: '#2f855a' },
  Summer: { months: new Set([5, 6, 7]), label: 'Summer (Jun–Aug)', color: '#d69e2e' },
  Autumn: { months: new Set([8, 9, 10]), label: 'Autumn (Sep–Nov)', color: '#c05621' },
};

export function seasonOfMonth(m0) {
  if (m0 === 11 || m0 <= 1) return 'Winter';
  if (m0 <= 4) return 'Spring';
  if (m0 <= 7) return 'Summer';
  return 'Autumn';
}

// Overlay lines avoid red/orange (pollution colours) and the primary blue.
const CMP_PAL = ['#0d8f83', '#b7508a', '#8a6f3b'];

const PM_STOPS = [
  [10, [79, 143, 122]],
  [25, [227, 184, 79]],
  [35, [224, 123, 57]],
  [55, [194, 59, 59]],
  [80, [110, 29, 69]],
];

const PCT_STOPS = [
  [0, [79, 143, 122]],
  [10, [227, 184, 79]],
  [25, [224, 123, 57]],
  [45, [194, 59, 59]],
  [70, [110, 29, 69]],
];

function interpColor(v, stops) {
  if (!Number.isFinite(v)) return 'var(--nodata)';
  if (v <= stops[0][0]) return `rgb(${stops[0][1].join(',')})`;
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a, c1] = stops[i - 1];
      const [b, c2] = stops[i];
      const t = (v - a) / (b - a);
      const rgb = c1.map((k, idx) => Math.round(k + (c2[idx] - k) * t));
      return `rgb(${rgb.join(',')})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(',')})`;
}

export const col = (v) => interpColor(v, PM_STOPS);
export const pctCol = (v) => interpColor(v, PCT_STOPS);

function inkOnRgb(rgbStr) {
  const m = rgbStr.match(/\d+/g);
  if (!m) return '#161a1d';
  const [r, g, b] = m.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b > 148 ? '#161a1d' : '#ffffff';
}

export const hh = (h) => `${String(h).padStart(2, '0')}:00`;
export const shortCity = (n) => n.replace('Ho Chi Minh City', 'HCMC');
export const rangeLabel = () => `${DB.meta[S.r[0]].date} to ${DB.meta[S.r[1]].date}`;
export const fullRange = () => `${DB.meta[0].date} to ${DB.meta[DB.days - 1].date}`;
export const varLabel = (k) => (CONFIG.ALL_VARS.find((v) => v[1] === k) || [k])[0];

export function inc(d) {
  const m = DB.meta[d];
  if (S.row != null && m.w !== S.row) return false;
  if (S.mon != null && m.m !== S.mon) return false;
  if (S.season && !SEASONS[S.season].months.has(m.m)) return false;
  return true;
}

export function activeScopeLabel() {
  const parts = [];
  if (S.season) parts.push(S.season);
  if (S.row != null) parts.push(DPL[S.row]);
  if (S.mon != null) parts.push(MNAME[S.mon]);
  return parts.join(' · ');
}

export function avg(c) {
  let sum = 0;
  let obs = 0;
  let daysFiltered = 0;
  let validDays = 0;
  let aboveWho = 0;
  let above55 = 0;

  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    daysFiltered++;
    const x = DB.P[c][d];
    if (x === x) {
      validDays++;
      const n = DB.O[c][d] || 24;
      sum += x * n;
      obs += n;
      if (x > CONFIG.WHO) aboveWho++;
      if (x > CONFIG.HIGH_THRESHOLD) above55++;
    }
  }
  return {
    m: obs ? sum / obs : NaN,
    o: obs,
    t: daysFiltered,
    validDays,
    aboveWhoPct: validDays ? (100 * aboveWho) / validDays : NaN,
    above55Pct: validDays ? (100 * above55) / validDays : NaN,
  };
}

function yearsInRange() {
  const yrs = new Set();
  for (let d = S.r[0]; d <= S.r[1]; d++) yrs.add(String(DB.meta[d].y));
  return yrs;
}

function expectedHoursForBucket(mode, bucketIdx, yrs) {
  let days = 0;
  const startY = Math.min(...[...yrs].map(Number));
  const endY = Math.max(...[...yrs].map(Number));
  for (let d = 0; d < DB.days; d++) {
    const m = DB.meta[d];
    if (m.y < startY || m.y > endY) continue;
    if (mode === 'dow' && m.w === bucketIdx) days++;
    if (mode === 'month' && m.m === bucketIdx) days++;
  }
  return days;
}

export function heatData(c, mode = S.hmMode) {
  const rowsCount = mode === 'month' ? 12 : 7;
  const sum = Array.from({ length: rowsCount }, () => Array(24).fill(0));
  const cnt = Array.from({ length: rowsCount }, () => Array(24).fill(0));
  const yrs = yearsInRange();

  if (mode === 'month') {
    for (const r of DB.HM[c] || []) {
      if (DB.HMyears && !yrs.has(r.y)) continue;
      sum[r.mo][r.h] += r.m * r.n;
      cnt[r.mo][r.h] += r.n;
    }
  } else {
    for (const r of DB.HD[c] || []) {
      if (DB.HDyears && !yrs.has(r.y)) continue;
      sum[r.w][r.h] += r.m * r.n;
      cnt[r.w][r.h] += r.n;
    }
  }
  return { sum, cnt, yrs };
}

export function hourStats(c) {
  const { sum, cnt } = heatData(c, S.hmMode);
  let rowIndices;
  if (S.hmMode === 'month') {
    if (S.mon != null) rowIndices = [S.mon];
    else if (S.season) rowIndices = [...SEASONS[S.season].months];
    else rowIndices = Array.from({ length: 12 }, (_, i) => i);
  } else {
    rowIndices = S.row != null ? [S.row] : [0, 1, 2, 3, 4, 5, 6];
  }
  const hs = Array(24).fill(0);
  const hn = Array(24).fill(0);
  for (const r of rowIndices) {
    for (let h = 0; h < 24; h++) {
      hs[h] += sum[r][h];
      hn[h] += cnt[r][h];
    }
  }
  const valid = hs.map((t, h) => (hn[h] ? [h, t / hn[h]] : null)).filter(Boolean);
  if (!valid.length) return null;
  return [
    valid.reduce((a, b) => (b[1] > a[1] ? b : a)),
    valid.reduce((a, b) => (b[1] < a[1] ? b : a)),
  ];
}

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

/* ============================================================================
   F3 + F7: Hour x Weekday / Hour x Month heatmap
   ============================================================================ */
let heatKey = null;
let heatRefs = null;

export function highlightHeatCell(r, h) {
  if (!heatRefs || !heatRefs.hover) return;
  const cell = heatRefs.cells[r * 24 + h];
  if (!cell) return;
  const x = Number(cell.getAttribute('x'));
  const y = Number(cell.getAttribute('y'));
  const w = Number(cell.getAttribute('width'));
  const ht = Number(cell.getAttribute('height'));
  const [out, inn] = heatRefs.hover.children;
  const set = (el, grow) => {
    el.style.x = `${x - grow}px`;
    el.style.y = `${y - grow}px`;
    el.style.width = `${w + grow * 2}px`;
    el.style.height = `${ht + grow * 2}px`;
  };
  set(out, 1.6);
  set(inn, 0.4);
  heatRefs.hover.style.opacity = '1';
  heatRefs.hours.forEach((el, i) => {
    el.classList.toggle('hl', i === h);
    el.style.display = i === h || el.dataset.always === '1' ? '' : 'none';
  });
  heatRefs.rowLbl.forEach((el, i) => el.classList.toggle('hl', i === r));
}

export function clearHeatCell() {
  if (!heatRefs || !heatRefs.hover) return;
  heatRefs.hover.style.opacity = '0';
  heatRefs.hours.forEach((el) => {
    el.classList.remove('hl');
    el.style.display = el.dataset.always === '1' ? '' : 'none';
  });
  heatRefs.rowLbl.forEach((el) => el.classList.remove('hl'));
}

function buildHeat(svg, rows, cw, ch, L, T) {
  let s =
    `<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<line x1="0" y1="0" x2="0" y2="5" stroke="var(--ink)" stroke-opacity="0.32" stroke-width="1.4"/></pattern></defs>`;
  for (let h = 0; h < 24; h++) {
    s += `<text class="lbl hr" x="${L + h * cw + cw / 2}" y="12" text-anchor="middle" data-hour-btn="${h}">${h}h</text>`;
  }
  rows.forEach((nm, r) => {
    s += `<text class="lbl row" x="${L - 7}" y="${T + r * ch + ch / 2 + 3.5}" text-anchor="end" data-row-btn="${r}" data-hm-hover="${r}">${nm}</text>`;
    for (let h = 0; h < 24; h++) {
      const pos = `x="${L + h * cw}" y="${T + r * ch}" width="${cw - 1.5}" height="${ch - 1.5}" rx="1.5"`;
      s += `<rect class="hm-cell" ${pos} data-r="${r}" data-h="${h}" data-hm-hover="${r}"/>`;
      s += `<rect class="hm-hatch" ${pos} fill="url(#hatch)" pointer-events="none" style="display:none"/>`;
    }
  });
  // Hover marker: two stacked outlines (white inside, ink outside) so it reads on every cell colour.
  s += `<g id="hm-hover" pointer-events="none" style="opacity:0"><rect class="hv-out"/><rect class="hv-in"/></g>`;
  svg.setAttribute('viewBox', `0 0 ${L + 24 * cw + 6} ${T + rows.length * ch + 4}`);
  svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  svg.innerHTML = s;
  heatRefs = {
    hover: svg.querySelector('#hm-hover'),
    hours: [...svg.querySelectorAll('.lbl.hr')],
    rowLbl: [...svg.querySelectorAll('.lbl.row')],
    cells: [...svg.querySelectorAll('.hm-cell')],
    hatch: [...svg.querySelectorAll('.hm-hatch')],
  };
}

export function heat() {
  const svg = $('#hm');
  const mode = S.hmMode;
  const rows = mode === 'month' ? MNAME : DNAME;
  const { sum, cnt, yrs } = heatData(S.c, mode);

  const hasData = cnt.some((row) => row.some((k) => k > 0));
  if (!hasData) {
    heatKey = null;
    svg.setAttribute('viewBox', '0 0 540 160');
    svg.innerHTML = `<text x="270" y="84" text-anchor="middle" style="font-size:13px;fill:var(--muted)">Not enough hourly data for this selection.</text>`;
    return;
  }

  const cw = 21;
  const ch = mode === 'month' ? 19 : 26;
  const activeRow = mode === 'month' ? S.mon : S.row;

  // Structure is built once per mode; every other draw only updates attributes
  // on the existing nodes so CSS transitions can run.
  if (heatKey !== mode || !heatRefs) {
    buildHeat(svg, rows, cw, ch, 42, 18);
    heatKey = mode;
  }

  const rel = S.hmScale === 'rel';
  let lo = Infinity;
  let hi = -Infinity;
  if (rel) {
    for (let r = 0; r < rows.length; r++) {
      for (let h = 0; h < 24; h++) {
        if (!cnt[r][h]) continue;
        const v = sum[r][h] / cnt[r][h];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
  }
  const span = hi > lo ? hi - lo : 1;
  const colorFor = rel ? (v) => col(10 + ((v - lo) / span) * 70) : col;

  heatRefs.hours.forEach((el, h) => {
    const isSelH = S.h === h;
    el.style.display = h % 3 === 0 || isSelH ? '' : 'none';
    el.dataset.always = h % 3 === 0 || isSelH ? '1' : '0';
    el.classList.toggle('sel', isSelH);
  });

  rows.forEach((nm, r) => {
    const isSelR = activeRow === r;
    const seasonHidden = mode === 'month' && S.season && !SEASONS[S.season].months.has(r);
    const expectedDays = expectedHoursForBucket(mode, r, yrs);
    const lbl = heatRefs.rowLbl[r];
    lbl.classList.toggle('sel', isSelR);
    lbl.style.opacity = seasonHidden ? 0.35 : 1;

    for (let h = 0; h < 24; h++) {
      const i = r * 24 + h;
      const rect = heatRefs.cells[i];
      const hatch = heatRefs.hatch[i];
      const k = cnt[r][h];
      if (!k) {
        rect.classList.add('nodata');
        rect.style.fill = 'transparent';
        rect.style.stroke = 'var(--rule)';
        rect.style.strokeWidth = '1';
        rect.style.opacity = '1';
        rect.setAttribute('data-tip', `${nm} ${hh(h)}\nNot enough data`);
        hatch.style.display = 'none';
        continue;
      }
      rect.classList.remove('nodata');
      const v = sum[r][h] / k;
      const covRatio = expectedDays ? k / expectedDays : 1;
      const lowCov = covRatio < 0.8;
      const isCellSelected = isSelR && S.h === h;
      const isDimmed = (activeRow != null && !isSelR) || seasonHidden;
      const isHourHighlight = S.h === h && activeRow == null;
      rect.style.fill = colorFor(v);
      rect.style.opacity = isDimmed ? 0.24 : 1;
      rect.style.stroke = isCellSelected || isHourHighlight ? 'var(--ink)' : 'transparent';
      rect.style.strokeWidth = isCellSelected ? '2' : isHourHighlight ? '1.2' : '0';
      rect.setAttribute(
        'data-tip',
        `${nm} · ${hh(h)}\n${f1(v)} µg/m³ (average)\n` +
          `${fi(k)} hourly obs (${(covRatio * 100).toFixed(0)}% coverage)${lowCov ? ' *Low coverage' : ''}\nClick to filter linked charts\n${CONFIG.PROVENANCE}`
      );
      hatch.style.display = lowCov ? '' : 'none';
    }
  });

  // Legend + note (text only, no markup rebuild)
  const legSpans = $('#legl').children;
  const legTxt = rel
    ? [`${f1(lo)} lowest`, f1(lo + span * 0.25), f1(lo + span * 0.5), f1(lo + span * 0.75), `${f1(hi)} highest µg/m³`]
    : ['10 (Least bad)', '15 WHO', '35', '55', '80+ µg/m³'];
  legTxt.forEach((t, i) => {
    if (legSpans[i]) legSpans[i].textContent = t;
  });

  const scope = activeScopeLabel();
  $('#hnBase').textContent = `${[...yrs].sort().join(', ')} · Hatched = <80% coverage`;
  const act = [scope, S.h != null ? `${hh(S.h)} (highlight only)` : ''].filter(Boolean).join(' · ');
  $('#hnActive').hidden = !act;
  $('#hnActiveB').textContent = act;
  const sc = $('#hnScale');
  sc.hidden = !rel;
  sc.textContent = ' · Colours compare cells within this city only. Switch to the fixed WHO scale to judge safety.';

  const hs = hourStats(S.c);
  $('#hmTitle').textContent = hs
    ? `${S.c}: air is worst around ${hh(hs[0][0])} and cleanest around ${hh(hs[1][0])}${scope ? ` (${scope})` : ''}`
    : `${S.c}: PM2.5 by hour of day`;
  $('#hmSub').textContent = `PM2.5 by hour of day and ${mode === 'month' ? 'month' : 'weekday'} (µg/m³, ${rel ? "this city's range" : 'fixed WHO scale'})`;
}

/* ============================================================================
   F4: Multi-city trend chart (clickable periods + hover city linking)
   ============================================================================ */
function groups() {
  const g = new Map();
  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    const m = DB.meta[d];
    const k = S.agg === 'daily' ? m.date : S.agg === 'monthly' ? m.date.slice(0, 7) : String(m.y);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(d);
  }
  return [...g];
}

function partialNote(ds) {
  if (S.row != null || S.mon != null || S.season || S.agg === 'daily') return '';
  const m = DB.meta[ds[0]];
  const exp =
    S.agg === 'monthly'
      ? new Date(Date.UTC(m.y, m.m + 1, 0)).getUTCDate()
      : m.y % 4 === 0 && (m.y % 100 !== 0 || m.y % 400 === 0)
        ? 366
        : 365;
  return ds.length < exp ? ` (partial: ${ds.length}/${exp}d)` : '';
}

export const trendNames = () => [S.c, ...[...S.cmp].filter((x) => x !== S.c)];
export const lineColor = (j) => (j === 0 ? 'var(--accent)' : CMP_PAL[(j - 1) % CMP_PAL.length]);

const TW = 560;
const TH = 248;
const TL = 44;
const TRM = 84;
const TB = 24;

let trShown = null; // what is currently on screen: { n, names, ser, mx }
let trCur = null; // final model (used by hover handlers)
let trHover = -1;
let trSig = '';

function trendModel() {
  const G = groups();
  const names = trendNames();
  if (!G.length) return { ok: false, msg: 'No observations match the current filter.' };
  const ser = names.map((c) =>
    G.map(([, ds]) => {
      let s = 0;
      let o = 0;
      for (const d of ds) {
        const x = DB.P[c][d];
        if (x === x) {
          const n = DB.O[c][d] || 24;
          s += x * n;
          o += n;
        }
      }
      return { v: o ? s / o : NaN, o };
    })
  );
  const vals = ser.flat().map((p) => p.v).filter(Number.isFinite);
  if (!vals.length) return { ok: false, msg: 'Not enough data in this date range.' };
  return { ok: true, G, names, ser, mx: Math.max(60, ...vals) * 1.1 };
}

function polyLen(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return len;
}

/**
 * Build the SVG body for one frame. `ser`/`mx` may be interpolated values;
 * `grow[j]` (0..1) draws line j in with a dash offset (overlay switched on).
 */
function trendMarkup(m, ser, mx, grow, opts = {}) {
  const { G, names } = m;
  const X = (i) => TL + (G.length > 1 ? (i * (TW - TL - TRM)) / (G.length - 1) : (TW - TL - TRM) / 2);
  const Y = (v) => TH - TB - (v / mx) * (TH - TB - 14);

  let st = '';
  const i2025Start = G.findIndex(([k]) => k.startsWith('2025'));
  let i2025End = -1;
  for (let i = G.length - 1; i >= 0; i--) {
    if (G[i][0].startsWith('2025')) {
      i2025End = i;
      break;
    }
  }
  if (i2025Start !== -1 && i2025End >= i2025Start) {
    const bx = X(i2025Start) - (G.length > 1 ? 3 : 18);
    const bw = Math.max(24, X(i2025End) - X(i2025Start) + (G.length > 1 ? 6 : 36));
    const bandTxt = bw < 115 ? '2025*' : '2025: check for model shift';
    st += `<rect x="${bx}" y="12" width="${bw}" height="${TH - TB - 12}" fill="var(--surface-alt)" opacity="0.78"/>`;
    st += `<text x="${bx + bw / 2}" y="${TH - TB - 5}" text-anchor="middle" style="font-size:9px;fill:var(--muted)">${bandTxt}</text>`;
  }

  [15, 35, 55].forEach((t) => {
    if (!S.thr.has(t)) return;
    const y = Y(t);
    const lbl = t === 15 ? '15 WHO' : String(t);
    st += `<line x1="${TL}" x2="${TW - TRM}" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-dasharray="4 3" opacity="0.55"/>`;
    st += `<text x="${TL - 5}" y="${y + 3.5}" text-anchor="end" style="font-size:9.5px">${lbl}</text>`;
  });

  const tickIdx = G.length === 1 ? [0] : [0, Math.floor((G.length - 1) / 2), G.length - 1];
  tickIdx.forEach((i, j) => {
    const anchor = G.length === 1 ? 'middle' : j === 0 ? 'start' : j === 2 ? 'end' : 'middle';
    st += `<text x="${X(i)}" y="${TH - 6}" text-anchor="${anchor}" style="font-size:10px">${G[i][0]}</text>`;
  });

  let dt = '';
  (opts.ghost || []).forEach((g) => {
    const gp = g.vals.map((v, i) => (Number.isFinite(v) ? [X(i), Y(v)] : null)).filter(Boolean);
    if (gp.length > 1) {
      dt += `<polyline fill="none" stroke="${g.color}" stroke-width="1.55" stroke-linejoin="round" opacity="${(0.82 * g.alpha).toFixed(2)}" pointer-events="none" points="${gp.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>`;
    }
  });
  const labs = [];
  names.forEach((c, j) => {
    const color = lineColor(j);
    const pts = ser[j].map((p, i) => (Number.isFinite(p.v) ? [X(i), Y(p.v)] : null)).filter(Boolean);
    if (pts.length > 1) {
      let dash = '';
      if (grow && grow[j] != null && grow[j] < 1) {
        const len = polyLen(pts);
        dash = ` stroke-dasharray="${len.toFixed(1)} ${len.toFixed(1)}" stroke-dashoffset="${(len * (1 - grow[j])).toFixed(1)}"`;
      }
      dt += `<polyline class="trend-line" data-trend-city="${c}" fill="none" stroke="${color}" stroke-width="${j === 0 ? 2.8 : 1.55}" stroke-linejoin="round" opacity="${j === 0 ? 1 : 0.82}"${dash} points="${pts.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>`;
    } else if (pts.length === 1) {
      dt += `<circle class="trend-line" data-trend-city="${c}" cx="${pts[0][0]}" cy="${pts[0][1]}" r="4" fill="${color}"/>`;
    }
    if (pts.length) {
      labs.push({ c, x: pts[pts.length - 1][0] + 6, y: pts[pts.length - 1][1] + 3.5, t: shortCity(c), color, b: j === 0 });
    }
  });
  labs.sort((a, b) => a.y - b.y);
  labs.forEach((l, i) => {
    if (i > 0 && l.y < labs[i - 1].y + 13) l.y = labs[i - 1].y + 13;
    l.y = Math.min(TH - TB - 2, Math.max(14, l.y));
    dt += `<text class="trend-label" data-c="${l.c}" data-city-hover="${l.c}" x="${l.x}" y="${l.y}" style="cursor:pointer;fill:${l.color};font-weight:${l.b ? 700 : 500};font-size:10.5px">${l.t}</text>`;
  });

  let annot = '';
  if (opts.annot) {
    annot = `<g class="tr-annot" style="--annot-delay:${opts.annotDelay || 0}ms">`;
    // Dry-season band (Dec-Apr) for daily/monthly views
    if (S.agg !== 'yearly') {
      let runStart = -1;
      let first = true;
      const inDry = (k) => {
        const mo = Number(k.slice(5, 7));
        return mo === 12 || mo <= 4;
      };
      for (let i = 0; i <= G.length; i++) {
        const dry = i < G.length && inDry(G[i][0]);
        if (dry && runStart < 0) runStart = i;
        if (!dry && runStart >= 0) {
          const half = G.length > 1 ? (TW - TL - TRM) / (G.length - 1) / 2 : 0;
          const x0 = Math.max(TL, X(runStart) - half);
          const x1 = Math.min(TW - TRM, X(i - 1) + half);
          annot += `<rect x="${x0}" y="12" width="${Math.max(1, x1 - x0)}" height="${TH - TB - 12}" fill="var(--ink)" opacity="0.055"/>`;
          if (first && x1 - x0 > 46) {
            annot += `<text x="${x0 + 4}" y="${TH - TB - 17}" style="font-size:9px;fill:var(--ink-2)">dry season</text>`;
            first = false;
          }
          runStart = -1;
        }
      }
    }
    // Peak of the selected city
    let pk = -1;
    ser[0].forEach((p, i) => {
      if (Number.isFinite(p.v) && (pk < 0 || p.v > ser[0][pk].v)) pk = i;
    });
    if (pk >= 0) {
      const px0 = X(pk);
      const py0 = Y(ser[0][pk].v);
      const right = px0 > TL + (TW - TL - TRM) * 0.55;
      annot +=
        `<circle cx="${px0}" cy="${py0}" r="4" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/>` +
        `<text x="${px0 + (right ? -7 : 7)}" y="${Math.max(11, py0 - 7)}" text-anchor="${right ? 'end' : 'start'}" style="font-size:10px;font-weight:600;fill:var(--ink);paint-order:stroke;stroke:var(--surface);stroke-width:3px">Peak ${G[pk][0]}: ${f1(ser[0][pk].v)}</text>`;
    }
    annot += `</g>`;
  }

  const ov =
    `<line id="vl" y1="12" y2="${TH - TB}" stroke="var(--ink)" stroke-dasharray="2 2" opacity="0"/>` +
    `<rect id="ov" x="${TL}" y="0" width="${TW - TL - TRM}" height="${TH - TB}" fill="transparent" style="cursor:${S.agg !== 'daily' ? 'pointer' : 'crosshair'}" data-tip=""/>`;

  return `<g class="tr-static">${st}</g><g class="tr-data">${dt}</g>${annot}${ov}`;
}

function bindTrendHandlers(svg) {
  if (svg.dataset.bound === '1') return;
  svg.dataset.bound = '1';
  svg.onpointermove = (e) => {
    const vl = svg.querySelector('#vl');
    const ov = svg.querySelector('#ov');
    if (!trCur || !vl || !ov) return;
    if (e.target.closest('.trend-label')) {
      vl.setAttribute('opacity', '0');
      return;
    }
    const { G, names, ser } = trCur;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * TW;
    const i = G.length > 1 ? Math.round(((x - TL) / (TW - TL - TRM)) * (G.length - 1)) : 0;
    if (i < 0 || i >= G.length) return;
    trHover = i;
    const px0 = TL + (G.length > 1 ? (i * (TW - TL - TRM)) / (G.length - 1) : (TW - TL - TRM) / 2);
    vl.setAttribute('x1', px0);
    vl.setAttribute('x2', px0);
    vl.setAttribute('opacity', '0.55');
    const scope = activeScopeLabel();
    const clickHint = S.agg !== 'daily' ? `\nClick to zoom into ${G[i][0]}` : '';
    ov.dataset.tip =
      `${G[i][0]}${partialNote(G[i][1])}${scope ? ' · ' + scope : ''}\n` +
      names
        .map((c, j) => `${c}: ${Number.isFinite(ser[j][i].v) ? f1(ser[j][i].v) + ' µg/m³' : 'no data'} (${fi(ser[j][i].o)} obs)`)
        .join('\n') +
      clickHint +
      `\n${CONFIG.PROVENANCE}`;
    highlightCalendarKey(G[i][0]);
  };
  svg.onpointerleave = () => {
    trHover = -1;
    const vl = svg.querySelector('#vl');
    if (vl) vl.setAttribute('opacity', '0');
    clearLinkedHighlights();
  };
  svg.addEventListener('click', (e) => {
    if (!e.target.closest('#ov') || !trCur) return;
    const { G } = trCur;
    if (trHover >= 0 && trHover < G.length && S.agg !== 'daily') {
      const ds = G[trHover][1];
      if (ds.length) {
        svg.dispatchEvent(
          new CustomEvent('airlens:zoom-range', {
            bubbles: true,
            detail: { start: ds[0], end: ds[ds.length - 1], key: G[trHover][0] },
          })
        );
      }
    }
  });
}

export function trend() {
  const svg = $('#tr');
  const m = trendModel();
  bindTrendHandlers(svg);

  if (!m.ok) {
    cancelTween('trend');
    trShown = null;
    trCur = null;
    trSig = '';
    svg.setAttribute('viewBox', `0 0 ${TW} ${TH}`);
    svg.innerHTML = `<text x="${TW / 2}" y="${TH / 2}" text-anchor="middle" style="font-size:13px;fill:var(--muted)">${m.msg}</text>`;
    return;
  }

  trCur = m;
  const sig =
    m.names.join('|') +
    '#' + S.agg + [...S.thr].join(',') + '#' +
    m.G.map((g) => g[0]).join(',') + '#' +
    m.ser.map((s) => s.map((p) => (Number.isFinite(p.v) ? p.v.toFixed(2) : 'x')).join(',')).join(';');
  if (sig === trSig && svg.querySelector('.tr-data')) {
    trendText(m);
    return;
  }
  trSig = sig;
  svg.setAttribute('viewBox', `0 0 ${TW} ${TH}`);
  const old = trShown;
  const oldData = svg.querySelector('.tr-data');

  // Same number of points: the lines slide. Otherwise: crossfade.
  const sameCount = !!old && old.n === m.G.length && !reduced();
  const overlays = m.names.slice(1);
  const oldOverlays = old ? old.names.slice(1) : [];
  // Slot mapping: primary slot always follows the primary city (slides Hanoi -> Da Nang);
  // overlays are matched by name.
  const src = (j) => {
    if (!old) return -1;
    if (j === 0) return 0;
    const k = old.names.indexOf(m.names[j]);
    return k > 0 ? k : -1;
  };
  const added = m.names.map((_, j) => src(j) < 0 && j > 0 && !!old);
  const removedAny = !!old && oldOverlays.some((n) => !overlays.includes(n));

  const ghosts = removedAny
    ? oldOverlays
        .filter((n) => !overlays.includes(n))
        .map((n) => {
          const k = old.names.indexOf(n);
          return { vals: old.ser[k].map((p) => p.v), color: lineColor(k) };
        })
    : [];

  const frame = (t, final) => {
    const ser = m.ser.map((s, j) => {
      const k = src(j);
      if (k < 0 || !old) return s;
      return s.map((p, i) => {
        const a = old.ser[k][i] ? old.ser[k][i].v : NaN;
        return { v: Number.isFinite(a) && Number.isFinite(p.v) ? lerp(a, p.v, t) : p.v, o: p.o };
      });
    });
    const mx = old ? lerp(old.mx, m.mx, t) : m.mx;
    const grow = added.map((a) => (a ? t : null));
    const ghost = sameCount && !final ? ghosts.map((g) => ({ ...g, alpha: 1 - t })) : [];
    svg.innerHTML = trendMarkup(m, ser, mx, grow, {
      ghost,
      ...(final ? { annot: true, annotDelay: sameCount ? 0 : 140 } : {}),
    });
    trShown = { n: m.G.length, names: m.names, ser, mx };
  };

  cancelTween('trend');
  if (sameCount) {
    tween('trend', DUR.slow, (t) => frame(t, t >= 1));
  } else {
    frame(1, true);
    if (old && oldData && !reduced()) {
      fadeGhost(svg, oldData);
      const nd = svg.querySelector('.tr-data');
      if (nd && nd.animate) nd.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE });
    }
  }

  trendText(m);
}

function trendText(m) {
  // Descriptive title from the data (9.5)
  const ser0 = m.ser[0];
  let pk = -1;
  ser0.forEach((p, i) => {
    if (Number.isFinite(p.v) && (pk < 0 || p.v > ser0[pk].v)) pk = i;
  });
  let title = `PM2.5 in ${S.c}`;
  if (pk >= 0) {
    const key = m.G[pk][0];
    if (S.agg === 'yearly') {
      title = `${S.c}: PM2.5 is highest in ${key}`;
    } else {
      const mo = Number(key.slice(5, 7)) - 1;
      const dry = mo === 11 || mo <= 3;
      title = `${S.c}: PM2.5 peaks in ${MNAME[mo]} ${key.slice(0, 4)}${dry ? ', in the dry season (Dec–Apr)' : ''}`;
    }
  }
  $('#trTitle').textContent = title;
  $('#trSub').textContent = `Multi-city PM2.5 trend (µg/m³, ${S.agg} average)`;

  const scope = activeScopeLabel();
  $('#tcap').textContent =
    `Average PM2.5 (µg/m³), ${S.agg}${scope ? ' · ' + scope : ''}.` +
    (S.row != null || S.mon != null || S.season ? ' Filtered by the weekday/month/season chips above.' : '') +
    (S.h != null ? ` The ${hh(S.h)} hour is highlighted on the heatmap only; this chart is not filtered by hour.` : '') +
    (S.agg !== 'daily' ? ' Click any point to zoom in; click a city label to focus it.' : '');
}

function fadeGhost(svg, oldData) {
  if (reduced() || !oldData.animate) return;
  const ghost = oldData.cloneNode(true);
  ghost.classList.add('tr-ghost');
  ghost.setAttribute('pointer-events', 'none');
  const nd = svg.querySelector('.tr-data');
  if (!nd) return;
  svg.insertBefore(ghost, nd);
  const a = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUR.base, easing: EASE, fill: 'forwards' });
  a.onfinish = () => ghost.remove();
  a.oncancel = () => ghost.remove();
}

/* ============================================================================
   F11: Calendar heatmap (linked with Heatmap, Trend, Scatter, WHO Card)
   ============================================================================ */
let calKey = null;
let calRefs = null;

function buildCalendar(svg, yr) {
  const jan1 = new Date(Date.UTC(yr, 0, 1));
  const jan1Dow = (jan1.getUTCDay() + 6) % 7;
  const dec31 = new Date(Date.UTC(yr, 11, 31));
  const totalDaysInYear = Math.round((dec31 - jan1) / 86400000) + 1;
  const totalWeeks = Math.ceil((jan1Dow + totalDaysInYear) / 7);
  const cell = 13;
  const step = 15;
  const L = 30;
  const T = 22;

  let s =
    `<defs><pattern id="cal-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<line x1="0" y1="0" x2="0" y2="5" stroke="var(--ink)" stroke-opacity="0.35" stroke-width="1.3"/></pattern></defs>`;

  ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].forEach((lbl, idx) => {
    if (lbl) s += `<text class="cal-dl" data-dow="${idx}" x="${L - 6}" y="${T + idx * step + cell - 2}" text-anchor="end" style="font-size:9.5px">${lbl}</text>`;
  });

  const monthCols = new Array(12).fill(null);
  for (let o = 0; o < totalDaysInYear; o++) {
    const dt = new Date(Date.UTC(yr, 0, 1 + o));
    const mo = dt.getUTCMonth();
    if (monthCols[mo] === null) monthCols[mo] = Math.floor((jan1Dow + o) / 7);
  }
  monthCols.forEach((wk, mo) => {
    if (wk === null) return;
    s += `<text class="cal-ml" data-mo="${mo}" x="${L + wk * step}" y="14" data-cal-month="${mo}" style="cursor:pointer;font-size:10px;font-weight:600;fill:var(--ink-2)">${MNAME[mo]}</text>`;
  });

  const list = [];
  for (let o = 0; o < totalDaysInYear; o++) {
    const dt = new Date(Date.UTC(yr, 0, 1 + o));
    const dateStr = dt.toISOString().slice(0, 10);
    const mo = dt.getUTCMonth();
    const dow = (dt.getUTCDay() + 6) % 7;
    const x = L + Math.floor((jan1Dow + o) / 7) * step;
    const y = T + dow * step;
    const idx = DB.dateIndex.get(dateStr);
    if (idx === undefined) {
      s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="var(--surface-alt)" stroke="var(--rule)" stroke-width="0.5" data-tip="${dateStr}\nOutside dataset"/>`;
      continue;
    }
    list.push({ idx, dateStr, mo, dow });
    s += `<rect class="cal-day" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" data-cal-month="${mo}" data-cal-date="${dateStr}" data-cal-ym="${dateStr.slice(0, 7)}" data-cal-dow="${dow}" data-cal-mo="${mo}"/>`;
    s += `<rect class="cal-hatch" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="url(#cal-hatch)" pointer-events="none" style="display:none"/>`;
  }

  s += `<rect id="cal-ring" x="-2" y="-2" width="${cell + 4}" height="${cell + 4}" rx="3" fill="none" stroke="var(--ink)" stroke-width="2" pointer-events="none" opacity="0"/>`;
  svg.setAttribute('viewBox', `0 0 ${L + totalWeeks * step + 8} ${T + 7 * step + 6}`);
  svg.innerHTML = s;
  const rects = svg.querySelectorAll('.cal-day');
  const hatches = svg.querySelectorAll('.cal-hatch');
  list.forEach((d, i) => {
    d.rect = rects[i];
    d.hatch = hatches[i];
  });
  calRefs = list;
}

export function calendar() {
  const svg = $('#cal');
  if (!svg || !DB.days) return;

  const years = [...new Set(DB.meta.map((m) => m.y))];
  if (!years.includes(S.calYr)) S.calYr = years.includes(2025) ? 2025 : years[years.length - 1];
  const calSel = $('#calyr');
  if (calSel && !calSel.options.length) {
    calSel.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join('');
  }
  if (calSel) calSel.value = String(S.calYr);

  const yr = S.calYr;
  // Cells are built once per year; later draws recolour them in place so fills transition.
  if (calKey !== yr || !calRefs || !svg.querySelector('.cal-day')) {
    buildCalendar(svg, yr);
    calKey = yr;
  }

  let validDays = 0;
  calRefs.forEach(({ idx, dateStr, mo, dow, rect, hatch }) => {
    const v = DB.P[S.c][idx];
    const vmax = DB.PMax[S.c][idx];
    const obs = DB.O[S.c][idx];
    if (!Number.isFinite(v)) {
      rect.classList.add('nodata');
      rect.style.fill = 'var(--nodata)';
      rect.style.opacity = '1';
      rect.setAttribute('data-tip', `${dateStr}\nNo observations`);
      hatch.style.display = 'none';
      return;
    }
    validDays++;
    const inSel = idx >= S.r[0] && idx <= S.r[1] && inc(idx);
    const whoMatch = !S.whoHighlight || v > CONFIG.WHO;
    const lowCov = obs < 19;
    rect.classList.remove('nodata');
    rect.style.fill = col(v);
    rect.style.opacity = inSel && whoMatch ? '1' : '0.16';
    rect.setAttribute(
      'data-tip',
      `${dateStr} (${DNAME[dow]})\nDaily mean: ${f1(v)} µg/m³` +
        (Number.isFinite(vmax) ? ` · Peak hour: ${f1(vmax)} µg/m³` : '') +
        `\n${obs}/24 hourly obs${lowCov ? ' *Low coverage' : ''}\nClick to zoom to ${MNAME[mo]} ${yr}\n${CONFIG.PROVENANCE}`
    );
    hatch.style.display = lowCov ? '' : 'none';
  });
  $('#calcap').textContent = `Daily PM2.5 in ${S.c} (${yr}, ${validDays} days). Click a month or day to zoom; active weekday/season filters dim non-matching days.`;
}

/* ============================================================================
   Correlations + On-Demand Weather Scatter (with clickable Season cross-filter)
   ============================================================================ */
const crv = (a, b) => {
  if (a === b) return [1, null];
  return DB.CR.get(`${S.c}|${S.lv}|${S.cm}|${a}|${b}`) || [NaN, 0];
};

const cc = (r) => {
  if (!Number.isFinite(r)) return 'none';
  return r >= 0
    ? `rgba(194,59,59,${Math.min(1, Math.abs(r) * 0.92 + 0.08).toFixed(2)})`
    : `rgba(43,108,176,${Math.min(1, Math.abs(r) * 0.92 + 0.08).toFixed(2)})`;
};

const lvName = () => (S.lv === 'daily_mean' ? 'daily averages' : 'hourly values');
const cmName = () => (S.cm === 'spearman' ? 'Spearman ρ' : 'Pearson r');

function ensureRk() {
  const box = $('#rk');
  if (box.dataset.ready === '1') return false;
  box.innerHTML =
    `<div id="rkRows">` +
    CONFIG.ALL_VARS.map(
      (v) =>
        `<div class="bar" data-v="${v[1]}"><span>${v[0]}${v[2] === 'weather' ? ' <small>wx</small>' : ''}</span><span class="track"><i></i></span><span class="num"></span></div>`
    ).join('') +
    `</div><p class="cap" id="rkCap" style="margin-top:8px"></p>`;
  box.dataset.ready = '1';
  return true;
}

let matN = 0;
let matRefs = null;

function buildMatrix(G) {
  const n = G.length;
  const cw = 33;
  const L = 76;
  const T = 6;
  let s = '';
  G.forEach((a, i) => {
    s += `<text class="mx-row" x="${L - 6}" y="${T + i * cw + cw / 2 + 3.5}" text-anchor="end" style="font-size:10px">${a[0]}</text>`;
    s += `<text class="mx-col" transform="translate(${L + i * cw + cw / 2 - 2},${T + n * cw + 12}) rotate(45)" style="font-size:10px">${a[0]}</text>`;
    G.forEach((b, j) => {
      const pos = `x="${L + j * cw}" y="${T + i * cw}" width="${cw - 1.5}" height="${cw - 1.5}" rx="1.5"`;
      s += `<rect ${pos} fill="var(--surface-alt)"/>`;
      s += `<rect class="mx-cell" ${pos} style="cursor:pointer" data-v="${a[1]}" data-vj="${b[1]}"/>`;
      s += `<text class="mx-txt" x="${L + j * cw + cw / 2 - 0.5}" y="${T + i * cw + cw / 2 + 3}" text-anchor="middle" style="font-size:8.5px;pointer-events:none"></text>`;
    });
  });
  const svg = $('#ch');
  svg.setAttribute('viewBox', `0 0 ${L + n * cw + 6} ${T + n * cw + 64}`);
  svg.innerHTML = s;
  matRefs = {
    rows: [...svg.querySelectorAll('.mx-row')],
    cols: [...svg.querySelectorAll('.mx-col')],
    cells: [...svg.querySelectorAll('.mx-cell')],
    txt: [...svg.querySelectorAll('.mx-txt')],
  };
  matN = n;
}

export function corr() {
  const rk = CONFIG.ALL_VARS.filter((v) => v[1] !== S.cv)
    .map((v) => [v, ...crv(S.cv, v[1])])
    .filter((x) => Number.isFinite(x[1]))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 10);

  $('#cv').value = S.cv;
  $('#lv').value = S.lv;
  if ($('#cm')) {
    $('#cm').value = S.cm;
    $('#cm').disabled = !DB.hasMethods;
  }

  // Ranked list: 20 persistent rows, the top 10 shown. Bars grow, rows slide to their new rank.
  const firstRk = ensureRk();
  const box = $('#rkRows');
  const rows = new Map([...box.children].map((el) => [el.dataset.v, el]));
  const order = rk.map(([v]) => v[1]);
  const rest = CONFIG.ALL_VARS.map((v) => v[1]).filter((k) => !order.includes(k));
  (firstRk ? (_e, fn) => fn() : flip)([...rows.values()], () => {
    order.concat(rest).forEach((k) => box.appendChild(rows.get(k)));
    rest.forEach((k) => {
      rows.get(k).style.display = 'none';
    });
    order.forEach((k) => {
      rows.get(k).style.display = '';
    });
  });
  rk.forEach(([v, r, m]) => {
    const el = rows.get(v[1]);
    const few = (m < 20000 && S.lv === 'hourly') || (m < 1000 && S.lv !== 'hourly');
    el.setAttribute(
      'data-tip',
      `${v[0]} vs ${varLabel(S.cv)}\n${cmName()} = ${r.toFixed(2)}\n${fi(m)} ${lvName()}${few ? ' (fewer samples)' : ''}\nClick to inspect\n${CONFIG.PROVENANCE}`
    );
    el.classList.toggle('active-bar', S.wx === v[1]);
    const bar = el.querySelector('.track i');
    bar.style.width = `${Math.abs(r) * 100}%`;
    bar.style.background = r >= 0 ? '#cd6b5d' : '#5b8cc4';
    el.querySelector('.num').textContent = `${r >= 0 ? '+' : ''}${r.toFixed(2)}`;
  });
  $('#rkCap').textContent = rk.length
    ? `Top 10 for ${varLabel(S.cv)} in ${S.c} (${cmName()}, ${lvName()}).`
    : 'No correlation data for this city.';

  // Progressive disclosure for the full matrix
  const matBox = $('#matrixBox');
  const matBtn = $('#toggleMatrix');
  if (matBox && matBtn) {
    matBox.hidden = !S.showMatrix;
    matBtn.textContent = S.showMatrix ? 'Hide 13×13 matrix' : 'Show full 13×13 matrix';
    matBtn.setAttribute('aria-expanded', String(S.showMatrix));
  }
  if (!S.showMatrix) return;

  const G = CONFIG.GRID;
  if (matN !== G.length || !matRefs || !$('#ch').querySelector('.mx-cell')) buildMatrix(G);
  const n = G.length;
  G.forEach((a, i) => {
    const isSel = a[1] === S.cv;
    matRefs.rows[i].style.fontWeight = isSel ? '700' : '';
    matRefs.rows[i].style.fill = isSel ? 'var(--ink)' : '';
    matRefs.cols[i].style.fontWeight = isSel ? '700' : '';
    matRefs.cols[i].style.fill = isSel ? 'var(--ink)' : '';
    G.forEach((b, j) => {
      const k = i * n + j;
      const [r, m] = crv(a[1], b[1]);
      const cell = matRefs.cells[k];
      cell.style.fill = cc(r);
      cell.style.stroke = isSel ? 'var(--ink)' : 'none';
      cell.style.strokeWidth = '1.2';
      cell.setAttribute(
        'data-tip',
        `${varLabel(a[1])} vs ${varLabel(b[1])}\n${cmName()} = ${Number.isFinite(r) ? r.toFixed(2) : 'n/a'}\n` +
          `${m ? fi(m) + ' ' + lvName() + ', ' : ''}${fullRange()}\n${CONFIG.PROVENANCE}`
      );
      const t = matRefs.txt[k];
      t.textContent = Number.isFinite(r) ? r.toFixed(2).replace(/^(-?)0\./, '$1.').replace('1.00', '1') : '–';
      t.style.fill = Math.abs(r) > 0.55 ? '#ffffff' : 'var(--ink)';
    });
  });
}

let scReady = false;
const scNodes = new Map();
const SVGNS = 'http://www.w3.org/2000/svg';
const WX_SHORT = {
  temperature_2m: 'Temperature',
  relative_humidity_2m: 'Humidity',
  wind_speed_10m: 'Wind',
  boundary_layer_height: 'Mixing height',
  precipitation: 'Rain',
};

export function scatter() {
  const svg = $('#sc');
  if (!svg || !DB.days) return;

  const wxMeta = CONFIG.WEATHER_DAILY.find((w) => w[0] === S.wx) || CONFIG.WEATHER_DAILY[0];
  const [wxKey, wxLabel, wxUnit] = wxMeta;

  // Pills are built once; later draws only toggle state so colour can transition.
  const pills = $('#wxpills');
  if (pills) {
    if (!pills.children.length) {
      pills.innerHTML = CONFIG.WEATHER_DAILY.map(([k, lbl]) => `<button type="button" data-wx="${k}">${WX_SHORT[k] || lbl}</button>`).join('');
    }
    [...pills.children].forEach((b) => b.classList.toggle('on', b.dataset.wx === S.wx));
  }
  const sp = $('#seasonPills');
  if (sp) {
    if (!sp.children.length) {
      sp.innerHTML = Object.entries(SEASONS)
        .map(([name, info]) => `<button type="button" class="season-pill" data-season="${name}" title="${info.label}. Click to filter the dashboard."><i style="background:${info.color}"></i>${name}</button>`)
        .join('');
    }
    [...sp.children].forEach((b) => {
      const active = S.season === b.dataset.season;
      b.classList.toggle('on', active);
      b.style.opacity = S.season && !active ? 0.5 : 1;
    });
  }

  const pts = [];
  const xArr = DB.W[S.c]?.[wxKey];
  if (xArr) {
    for (let d = S.r[0]; d <= S.r[1]; d++) {
      const y = DB.P[S.c][d];
      const x = xArr[d];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        pts.push({ x, y, date: DB.meta[d].date, season: seasonOfMonth(DB.meta[d].m), active: inc(d) });
      }
    }
  }

  const W = 520;
  const H = 250;
  const L = 42;
  const R = 16;
  const T = 14;
  const B = 34;

  if (!pts.length) {
    scReady = false;
    scNodes.clear();
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" style="font-size:12px;fill:var(--muted)">No paired daily observations for ${wxLabel}.</text>`;
    return;
  }
  if (!scReady || !svg.querySelector('#sc-pts')) {
    svg.innerHTML = '<g id="sc-axes"></g><g id="sc-pts"></g>';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    scNodes.clear();
    scReady = true;
  }

  const xMin = Math.min(...pts.map((p) => p.x));
  const xMax = Math.max(...pts.map((p) => p.x));
  const xPad = (xMax - xMin || 1) * 0.05;
  const yMax = Math.max(60, ...pts.map((p) => p.y)) * 1.08;
  const X = (v) => L + ((v - (xMin - xPad)) / ((xMax - xMin || 1) + 2 * xPad)) * (W - L - R);
  const Y = (v) => H - B - (v / yMax) * (H - T - B);

  let s = '';
  s += `<line x1="${L}" x2="${W - R}" y1="${Y(15)}" y2="${Y(15)}" stroke="var(--muted)" stroke-dasharray="3 3" opacity="0.5"/>`;
  s += `<text x="${L - 5}" y="${Y(15) + 3}" text-anchor="end" style="font-size:9.5px">15</text>`;
  const yMid = Math.round(yMax / 2);
  [0, yMid, Math.round(yMax * 0.92)].forEach((yv) => {
    if (yv === 0 && Math.abs(Y(0) - Y(15)) < 13) return;
    s += `<text x="${L - 5}" y="${Y(yv) + 3}" text-anchor="end" style="font-size:9.5px">${yv}</text>`;
  });
  [xMin, (xMin + xMax) / 2, xMax].forEach((xv, idx) => {
    const anchor = idx === 0 ? 'start' : idx === 2 ? 'end' : 'middle';
    s += `<text x="${X(xv)}" y="${H - 15}" text-anchor="${anchor}" style="font-size:9.5px">${xv.toFixed(1)}</text>`;
  });
  s += `<text x="${(L + W - R) / 2}" y="${H - 2}" text-anchor="middle" style="font-size:10px;fill:var(--ink-2)">${wxLabel} (${wxUnit})</text>`;
  s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="var(--rule-strong)" stroke-width="1"/>`;
  s += `<line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" stroke="var(--rule-strong)" stroke-width="1"/>`;
  svg.querySelector('#sc-axes').innerHTML = s;

  // Points are persistent nodes keyed by date: they glide to new positions, new ones fade in, old ones fade out.
  const layer = svg.querySelector('#sc-pts');
  const seen = new Set();
  const fresh = [];
  let activeCount = 0;
  for (const p of pts) {
    seen.add(p.date);
    let c = scNodes.get(p.date);
    if (!c) {
      c = document.createElementNS(SVGNS, 'circle');
      c.setAttribute('data-sc-date', p.date);
      c.style.cx = `${X(p.x).toFixed(1)}px`;
      c.style.cy = `${Y(p.y).toFixed(1)}px`;
      c.style.r = '2px';
      c.style.fillOpacity = '0';
      layer.appendChild(c);
      scNodes.set(p.date, c);
      fresh.push(c);
    }
    if (c._gone) {
      clearTimeout(c._t);
      c._gone = false;
    }
  }
  if (fresh.length) layer.getBoundingClientRect(); // commit the start state so the transition runs
  for (const p of pts) {
    if (p.active) activeCount++;
    const c = scNodes.get(p.date);
    c.style.cx = `${X(p.x).toFixed(1)}px`;
    c.style.cy = `${Y(p.y).toFixed(1)}px`;
    c.style.r = `${p.active ? 2.8 : 2}px`;
    c.style.fill = SEASONS[p.season].color;
    c.style.fillOpacity = p.active ? '0.62' : '0.08';
    c.setAttribute('data-tip', `${p.date} (${p.season})\nPM2.5: ${f1(p.y)} µg/m³\n${wxLabel}: ${p.x.toFixed(1)} ${wxUnit}\n${CONFIG.PROVENANCE}`);
  }
  for (const [k, c] of scNodes) {
    if (seen.has(k) || c._gone) continue;
    c._gone = true;
    c.style.fillOpacity = '0';
    c._t = setTimeout(() => {
      c.remove();
      scNodes.delete(k);
    }, DUR.base + 60);
  }

  const [pairR] = DB.CR.get(`${S.c}|daily_mean|${S.cm}|pm2_5|${wxKey}`) || [NaN];
  const rText = Number.isFinite(pairR) ? ` · ${cmName()} = ${pairR.toFixed(2)}` : '';
  $('#sccap').textContent = `${fi(activeCount)} days in ${S.c}${rText}.`;
}

/* ============================================================================
   F5 + F10: Vietnam Map (neutral provinces + city markers) & City Ranking
   ============================================================================ */
const MW = 600;
const MH = 760;
const MM = 18;
const merc = (lo, la) => [(lo * Math.PI) / 180, -Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360))];
const polys = (f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
let px = () => [0, 0];
let MP = null;
let mkShown = false;

export function mapInit() {
  const svg = $('#mp');
  mkShown = false;
  mkBuilt = false;
  if (!DB.geo) {
    svg.innerHTML = `<text x="20" y="40">Map outline not loaded (${CONFIG.GEO_URL}).</text>`;
    return;
  }
  const feats = DB.geo.features;
  let x0 = 1e9;
  let x1 = -1e9;
  let y0 = 1e9;
  let y1 = -1e9;
  feats.forEach((f) =>
    polys(f).forEach((pl) =>
      pl.forEach((ring) =>
        ring.forEach(([lo, la]) => {
          const [a, b] = merc(lo, la);
          x0 = Math.min(x0, a);
          x1 = Math.max(x1, a);
          y0 = Math.min(y0, b);
          y1 = Math.max(y1, b);
        })
      )
    )
  );
  const k = Math.min((MW - 2 * MM) / (x1 - x0), (MH - 2 * MM) / (y1 - y0));
  const tx = (MW - k * (x0 + x1)) / 2;
  const ty = (MH - k * (y0 + y1)) / 2;
  px = (lo, la) => {
    const [a, b] = merc(lo, la);
    return [a * k + tx, b * k + ty];
  };

  MP = { names: new Map(feats.map((f) => [Number(f.properties.Ma), f.properties.TinhThanh])) };
  const paths = feats
    .map((f) => {
      const d = polys(f)
        .map((pl) => pl.map((ring) => 'M' + ring.map(([lo, la]) => px(lo, la).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z').join(''))
        .join('');
      return `<path class="prov" fill-rule="evenodd" d="${d}"/>`;
    })
    .join('');

  let grid = '';
  [22, 18, 14, 10].forEach((la) => {
    const y = px(100, la)[1];
    grid += `<line x1="0" x2="${MW}" y1="${y}" y2="${y}" class="gl"/><text x="6" y="${y - 4}" style="font-size:9.5px;opacity:.7">${la}°N</text>`;
  });
  [104, 108, 112, 116].forEach((lo) => {
    const x = px(lo, 0)[0];
    grid += `<line y1="0" y2="${MH}" x1="${x}" x2="${x}" class="gl"/><text x="${x + 4}" y="${MH - 6}" style="font-size:9.5px;opacity:.7">${lo}°E</text>`;
  });

  svg.setAttribute('viewBox', `0 0 ${MW} ${MH}`);
  svg.innerHTML =
    `<defs>` +
      `<linearGradient id="lg-mean">${[10, 20, 35, 55, 80].map((v, i) => `<stop offset="${i * 25}%" stop-color="${col(v)}"/>`).join('')}</linearGradient>` +
      `<linearGradient id="lg-pct">${[0, 10, 25, 45, 70].map((v, i) => `<stop offset="${i * 25}%" stop-color="${pctCol(v)}"/>`).join('')}</linearGradient>` +
      `<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-opacity=".28"/></filter>` +
    `</defs>` +
    `<rect width="${MW}" height="${MH}" rx="4" fill="var(--sea)"/>${grid}<g id="pv">${paths}</g><g id="mk"></g><g id="mplg"></g>`;
}

function cityMonthlySparkline(city) {
  const buckets = new Map();
  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    const k = DB.meta[d].date.slice(0, 7);
    if (!buckets.has(k)) buckets.set(k, { sum: 0, obs: 0 });
    const v = DB.P[city][d];
    if (v === v) {
      const n = DB.O[city][d] || 24;
      buckets.get(k).sum += v * n;
      buckets.get(k).obs += n;
    }
  }
  const vals = [...buckets.values()].map((b) => (b.obs ? b.sum / b.obs : NaN)).filter(Number.isFinite);
  if (vals.length < 2) return '';
  const w = 180;
  const h = 36;
  const mx = Math.max(55, ...vals) * 1.1;
  const pts = vals.map((v, i) => `${((i * w) / (vals.length - 1)).toFixed(1)},${(h - 4 - (v / mx) * (h - 8)).toFixed(1)}`);
  const y15 = (h - 4 - (15 / mx) * (h - 8)).toFixed(1);
  return (
    `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true">` +
    `<line x1="0" x2="${w}" y1="${y15}" y2="${y15}" stroke="var(--muted)" stroke-dasharray="2 2" opacity="0.6"/>` +
    `<polyline fill="none" stroke="var(--accent)" stroke-width="1.75" points="${pts.join(' ')}"/>` +
    `</svg>`
  );
}

function updateRank(ord, A, valOf, colorOf, isPct, mx) {
  const box = $('#rank');
  const firstRank = box.dataset.ready !== '1';
  if (firstRank) {
    box.innerHTML = CONFIG.CITIES.map(
      (c) =>
        `<div class="bar" data-c="${c.name}" data-city-hover="${c.name}"><span><b></b> ${c.name}</span><span class="track"><i></i></span><span class="num"></span></div>`
    ).join('');
    box.dataset.ready = '1';
  }
  const rows = new Map([...box.children].map((el) => [el.dataset.c, el]));
  const ranked = ord.map((i) => CONFIG.CITIES[i].name);
  const hidden = CONFIG.CITIES.map((c) => c.name).filter((n) => !ranked.includes(n));

  // FLIP: rows slide to their new rank instead of jumping
  (firstRank ? (_els, fn) => fn() : flip)([...rows.values()], () => {
    ranked.concat(hidden).forEach((n) => box.appendChild(rows.get(n)));
    hidden.forEach((n) => {
      rows.get(n).style.display = 'none';
    });
    ranked.forEach((n) => {
      rows.get(n).style.display = '';
    });
  });

  ord.forEach((i, k) => {
    const n = CONFIG.CITIES[i].name;
    const el = rows.get(n);
    const v = valOf(A[i]);
    const on = n === S.c || S.cmp.has(n);
    const tip = isPct
      ? `${n}\n${f1(v)}% of days > 55 µg/m³ (mean ${f1(A[i].m)} µg/m³)\n${fi(A[i].o)} hourly observations\n${CONFIG.PROVENANCE}`
      : `${n}\n${f1(v)} µg/m³ average\n${fi(A[i].o)} hourly observations\n${CONFIG.PROVENANCE}`;
    el.classList.toggle('active-bar', n === S.c);
    el.setAttribute('data-tip', tip);
    el.querySelector('b').textContent = `${k + 1}.`;
    const bar = el.querySelector('.track i');
    bar.style.width = `${Math.max(2, (v / mx) * 100)}%`;
    bar.style.background = n === S.c ? colorOf(v) : 'var(--muted)';
    bar.style.opacity = on ? 1 : 0.4;
    el.querySelector('.num').textContent = isPct ? `${f1(v)}%` : f1(v);
  });
}

let mkBuilt = false;
let mkRefs = new Map();

// Markers are built once; later draws change fill, radius and value in place so they animate.
function buildMarkers() {
  let h = '';
  CONFIG.CITIES.forEach((c) => {
    const [x, y] = px(c.lon, c.lat);
    const left = c.name === 'Hanoi';
    const nm = shortCity(c.name);
    const w = nm.length * 6.5 + 14;
    const lx = left ? x - 13 - 7 - w : x + 13 + 7;
    h +=
      `<g data-c="${c.name}" data-city-hover="${c.name}" tabindex="0" role="button" style="cursor:pointer">` +
      `<circle class="pulse" cx="${x}" cy="${y}" r="12" style="display:none"/>` +
      `<circle class="mk-halo" cx="${x}" cy="${y}" r="15" fill="var(--surface)" filter="url(#sh)"/>` +
      `<circle class="mk-dot" cx="${x}" cy="${y}" r="12" stroke-width="2.5"/>` +
      `<text class="mk-val" x="${x}" y="${y + 3.5}" text-anchor="middle" style="font-size:10.5px;font-weight:700;pointer-events:none"></text>` +
      `<rect class="mk-lbl" x="${lx}" y="${y - 9}" width="${w}" height="18" rx="3" fill="var(--surface)" fill-opacity=".95"/>` +
      `<text class="mk-name" x="${lx + w / 2}" y="${y + 3.5}" text-anchor="middle" style="font-size:10.5px;fill:var(--ink);pointer-events:none">${nm}</text>` +
      `</g>`;
  });
  const mk = $('#mk');
  mk.innerHTML = h;
  mkRefs = new Map();
  mk.querySelectorAll(':scope > g').forEach((g) => {
    mkRefs.set(g.dataset.c, {
      g,
      pulse: g.querySelector('.pulse'),
      halo: g.querySelector('.mk-halo'),
      dot: g.querySelector('.mk-dot'),
      val: g.querySelector('.mk-val'),
      lbl: g.querySelector('.mk-lbl'),
      name: g.querySelector('.mk-name'),
    });
  });
  mkBuilt = true;
}

export function map() {
  const isPct = S.metric === 'above55';
  const A = CONFIG.CITIES.map((c) => avg(c.name));
  const valOf = (a) => (isPct ? a.above55Pct : a.m);
  const colorOf = (v) => (isPct ? pctCol(v) : col(v));

  const ord = A.map((_, i) => i)
    .filter((i) => Number.isFinite(valOf(A[i])))
    .sort((a, b) => valOf(A[b]) - valOf(A[a]));

  if (DB.geo) {
    const ticks = isPct ? [[0, '0%'], [25, '25%'], [45, '45%'], [70, '70%+']] : [[10, '10'], [35, '35'], [55, '55'], [80, '80+']];
    const gradId = isPct ? 'lg-pct' : 'lg-mean';
    const maxTick = isPct ? 70 : 80;
    const minTick = isPct ? 0 : 10;
    $('#mplg').innerHTML =
      `<g transform="translate(${MW - 190},14)">` +
      `<rect width="176" height="62" rx="4" fill="var(--surface)" fill-opacity=".95" stroke="var(--rule)"/>` +
      `<text x="10" y="17" style="font-size:10px;font-weight:600;fill:var(--ink)">${isPct ? 'Days > 55 µg/m³ (%)' : 'Average PM2.5 (µg/m³)'}</text>` +
      `<rect x="10" y="25" width="154" height="8" rx="2" fill="url(#${gradId})"/>` +
      ticks
        .map(([v, t]) => {
          const tx = 10 + ((v - minTick) / (maxTick - minTick)) * 154;
          const anchor = v === minTick ? 'start' : v === maxTick ? 'end' : 'middle';
          return `<text x="${tx}" y="48" text-anchor="${anchor}" style="font-size:9.5px">${t}</text>`;
        })
        .join('') +
      `</g>`;

    if (!mkBuilt) buildMarkers();
    CONFIG.CITIES.forEach((c, i) => {
      const m = mkRefs.get(c.name);
      const a = A[i];
      const val = valOf(a);
      if (!Number.isFinite(val)) {
        m.g.style.display = 'none';
        return;
      }
      m.g.style.display = '';
      const on = c.name === S.c;
      const shown = on || S.cmp.has(c.name);
      const cov = Math.min(1, a.o / (a.t * 24 || 1));
      const r = 10 + 3 * cov;
      const fill = colorOf(val);
      const valLabel = isPct ? `${Math.round(val)}%` : String(Math.round(val));
      const tipVal = isPct ? `${f1(val)}% of days > 55 µg/m³ (mean ${f1(a.m)} µg/m³)` : `${f1(a.m)} µg/m³ average`;

      m.g.style.opacity = shown ? 1 : 0.55;
      m.g.setAttribute('aria-label', `${c.name}, ${tipVal}`);
      m.g.setAttribute(
        'data-tip',
        `${c.name}\n${tipVal}, rank ${ord.indexOf(i) + 1} of ${ord.length}\n${fi(a.o)} hourly obs (${(cov * 100).toFixed(0)}% coverage), ${rangeLabel()}\nClick to select city\n${CONFIG.PROVENANCE}`
      );
      m.pulse.style.display = on ? '' : 'none';
      m.pulse.style.fill = fill;
      m.pulse.style.r = `${r}px`;
      m.halo.style.r = `${r + 3}px`;
      m.dot.style.r = `${r}px`;
      m.dot.style.fill = fill;
      m.dot.style.stroke = on ? 'var(--ink)' : 'transparent';
      setValue(m.val, valLabel);
      m.val.style.fill = inkOnRgb(fill);
      m.lbl.style.stroke = on ? 'var(--ink)' : 'var(--rule)';
      m.name.style.fontWeight = on ? 700 : 500;
    });
    if (!mkShown) {
      mkShown = true;
      $('#mk')
        .querySelectorAll(':scope > g')
        .forEach((g, i) => {
          g.classList.add('mk-in');
          g.style.animationDelay = `${i * 40}ms`;
        });
    }
  }

  const mx = Math.max(isPct ? 1 : 10, ...ord.map((i) => valOf(A[i])));
  updateRank(ord, A, valOf, colorOf, isPct, mx);
  const cmpTitle = $('#cmpTitle');
  if (cmpTitle) cmpTitle.textContent = `How does ${S.c} compare across Vietnam?`;

  const ci = CONFIG.CITIES.findIndex((c) => c.name === S.c);
  const a = A[ci];
  const infoKey = `${S.c}|${S.metric}|${rangeLabel()}|${S.row}|${S.mon}|${S.season}`;
  const hs = hourStats(S.c);
  $('#cityinfo').innerHTML = Number.isFinite(a.m)
    ? `<div class="cityhead"><div><h4>${S.c}</h4><span class="mut">${MP ? MP.names.get(CONFIG.CITIES[ci].ma) : ''} · Rank ${ord.indexOf(ci) + 1} of ${ord.length}</span></div>${cityMonthlySparkline(S.c)}</div>` +
      `<dl>` +
        `<dt>Average PM2.5</dt><dd>${f1(a.m)} µg/m³</dd>` +
        `<dt>Days &gt; 55 µg/m³</dt><dd>${f1(a.above55Pct)}%</dd>` +
        `<dt>Days &gt; WHO 15</dt><dd>${f1(a.aboveWhoPct)}%</dd>` +
        `<dt>Worst hour</dt><dd>${hs ? `${hh(hs[0][0])} (${f1(hs[0][1])})` : 'n/a'}</dd>` +
      `</dl>`
    : '';
  if ($('#cityinfo').dataset.key !== infoKey) {
    $('#cityinfo').dataset.key = infoKey;
    fadeIn($('#cityinfo'));
  }
}

/* ============================================================================
   F8: Reactive & clickable summary cards + dynamic masthead lede
   ============================================================================ */
export function cards() {
  const c = S.c;
  const P = DB.P[c];
  const ms = Array(12).fill(0);
  const mn = Array(12).fill(0);
  const months = new Set();

  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    const x = P[d];
    if (x !== x) continue;
    const m = DB.meta[d];
    const n = DB.O[c][d] || 24;
    ms[m.m] += x * n;
    mn[m.m] += n;
    months.add(m.y * 12 + m.m);
  }

  let wm = null;
  if (months.size > 1) {
    ms.forEach((t, i) => {
      if (mn[i] && (!wm || t / mn[i] > wm[1])) wm = [i, t / mn[i]];
    });
  }

  const a = avg(c);
  const hs = hourStats(c);
  const scope = activeScopeLabel();
  const scopeTag = scope ? ` (${scope})` : '';

  const finding = $('#vtFinding');
  if (finding) {
    finding.textContent =
      hs && Number.isFinite(a.m)
        ? `${c} averaged ${f1(a.m)} µg/m³, peaks at ${hh(hs[0][0])}, and ${Math.round(a.aboveWhoPct)}% of days exceed the WHO 15 µg/m³ guideline.`
        : `No valid observations for ${c} in the selected filter.`;
  }

  const box = ensureCards();
  const specs = [
    ['Average PM2.5', a.o ? `${f1(a.m)} µg/m³` : 'n/a', a.o ? `${fi(a.o)} obs (${((a.o / (a.t * 24 || 1)) * 100).toFixed(0)}% coverage)` : 'No data', {}, false],
    [
      'Days > WHO (15)',
      Number.isFinite(a.aboveWhoPct) ? `${Math.round(a.aboveWhoPct)}%` : 'n/a',
      `${fi(a.validDays)} days · Click to spotlight`,
      { 'data-card': 'who', tabindex: '0', role: 'button' },
      S.whoHighlight,
    ],
    [
      `Worst hour${scopeTag}`,
      hs ? hh(hs[0][0]) : 'n/a',
      hs ? `Peak ${f1(hs[0][1])} · Least bad ${hh(hs[1][0])} (${f1(hs[1][1])})` : 'No data',
      hs ? { 'data-card': 'hour', 'data-hour-val': String(hs[0][0]), tabindex: '0', role: 'button' } : {},
      hs && S.h === hs[0][0],
    ],
    [
      'Worst month',
      wm ? MNAME[wm[0]] : 'n/a',
      wm ? `Avg ${f1(wm[1])} µg/m³ · Click to filter` : 'Needs span > 1 month',
      wm ? { 'data-card': 'month', 'data-month-val': String(wm[0]), tabindex: '0', role: 'button' } : {},
      wm && S.mon === wm[0],
    ],
  ];
  specs.forEach(([title, value, note, attrs, active], i) => {
    const el = box.children[i];
    el.children[0].textContent = title;
    const hadValue = el.children[1].textContent !== '';
    if (setValue(el.children[1], value) && hadValue) flash(el);
    el.children[2].textContent = note;
    ['data-card', 'data-hour-val', 'data-month-val', 'tabindex', 'role'].forEach((k) => el.removeAttribute(k));
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    el.classList.toggle('clickable', !!attrs['data-card']);
    el.classList.toggle('sc-on', !!active);
  });
}

function ensureCards() {
  const box = $('#cards');
  if (box.dataset.ready !== '1') {
    box.innerHTML = [0, 1, 2, 3].map(() => '<div class="sc"><small></small><b></b><span></span></div>').join('');
    box.dataset.ready = '1';
  }
  return box;
}

/* ============================================================================
   Overview "stem": three author-driven answers (Q1 when, Q2 trend, Q3 compare)
   ============================================================================ */
function miniLine(vals, refY) {
  const W = 240;
  const H = 56;
  const v = vals.filter(Number.isFinite);
  if (v.length < 2) return '';
  const mx = Math.max(55, ...v) * 1.1;
  const pts = vals
    .map((x, i) => (Number.isFinite(x) ? `${((i * (W - 4)) / (vals.length - 1) + 2).toFixed(1)},${(H - 4 - (x / mx) * (H - 10)).toFixed(1)}` : null))
    .filter(Boolean);
  const y = (H - 4 - (refY / mx) * (H - 10)).toFixed(1);
  return (
    `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-dasharray="3 3" opacity="0.6"/>` +
    `<text x="2" y="${Number(y) - 3}" style="font-size:8.5px">WHO 15</text>` +
    `<polyline fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round" points="${pts.join(' ')}"/>`
  );
}

export function story() {
  if (!$('#q1a')) return;
  const c = S.c;
  const storyKey = `${c}|${S.r[0]}|${S.r[1]}|${S.row}|${S.mon}|${S.season}`;
  const changed = story.key !== storyKey;
  story.key = storyKey;

  // Q1: hour of day
  const { sum, cnt } = heatData(c, 'dow');
  const byHour = Array.from({ length: 24 }, (_, h) => {
    let t = 0;
    let n = 0;
    for (let r = 0; r < 7; r++) {
      t += sum[r][h];
      n += cnt[r][h];
    }
    return n ? t / n : NaN;
  });
  const okH = byHour.map((v, h) => [h, v]).filter((x) => Number.isFinite(x[1]));
  if (okH.length) {
    const w = okH.reduce((a, b) => (b[1] > a[1] ? b : a));
    const b = okH.reduce((a, b2) => (b2[1] < a[1] ? b2 : a));
    $('#q1a').innerHTML =
      `<b>${c}</b> is worst at <b>${hh(w[0])}</b> (${f1(w[1])} µg/m³) and cleanest at <b>${hh(b[0])}</b> (${f1(b[1])})` +
      `${b[1] > CONFIG.WHO ? ', still above the WHO limit of 15' : ''}.`;
    const mx = Math.max(...okH.map((x) => x[1]));
    $('#q1c').innerHTML = byHour
      .map((v, h) => {
        if (!Number.isFinite(v)) return '';
        const bh = Math.max(2, (v / mx) * 48);
        return `<rect x="${(h * 10).toFixed(1)}" y="${(52 - bh).toFixed(1)}" width="8.4" height="${bh.toFixed(1)}" rx="1" fill="${col(v)}" stroke="${h === w[0] ? 'var(--ink)' : 'none'}" stroke-width="1.5" data-tip="${hh(h)} · ${f1(v)} µg/m³"/>`;
      })
      .join('');
  } else {
    $('#q1a').textContent = 'Not enough hourly data.';
    $('#q1c').innerHTML = '';
  }

  // Q2: change over time
  const last = DB.meta[DB.days - 1];
  const partLastYr = last.m < 11;
  const ys = {};
  const ms = Array(12).fill(0);
  const mn = Array(12).fill(0);
  const monthly = new Map();
  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    const x = DB.P[c][d];
    if (x !== x) continue;
    const m = DB.meta[d];
    const o = DB.O[c][d] || 24;
    ms[m.m] += x * o;
    mn[m.m] += o;
    const k = m.date.slice(0, 7);
    if (!monthly.has(k)) monthly.set(k, [0, 0]);
    monthly.get(k)[0] += x * o;
    monthly.get(k)[1] += o;
    if (!partLastYr || m.m <= last.m) {
      if (!ys[m.y]) ys[m.y] = [0, 0];
      ys[m.y][0] += x * o;
      ys[m.y][1] += o;
    }
  }
  const yk = Object.keys(ys).sort();
  const mv = ms.map((t, i) => (mn[i] ? [i, t / mn[i]] : null)).filter(Boolean);
  if (mv.length) {
    const worst = mv.reduce((a, b) => (b[1] > a[1] ? b : a));
    if (yk.length > 1) {
      const a0 = ys[yk[0]][0] / ys[yk[0]][1];
      const a1 = ys[yk[yk.length - 1]][0] / ys[yk[yk.length - 1]][1];
      const pct = (a1 / a0) * 100 - 100;
      $('#q2a').innerHTML =
        `Yearly average went from <b>${f1(a0)}</b> in ${yk[0]} to <b>${f1(a1)}</b> in ${yk[yk.length - 1]} ` +
        `(<b>${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%</b>). The worst month is <b>${MNAME[worst[0]]}</b>.`;
    } else {
      const best = mv.reduce((a, b) => (b[1] < a[1] ? b : a));
      $('#q2a').innerHTML = `Worst month is <b>${MNAME[worst[0]]}</b> (${f1(worst[1])}); cleanest is <b>${MNAME[best[0]]}</b> (${f1(best[1])}).`;
    }
    $('#q2c').innerHTML = miniLine([...monthly.values()].map((b) => (b[1] ? b[0] / b[1] : NaN)), CONFIG.WHO);
  } else {
    $('#q2a').textContent = 'No data for this selection.';
    $('#q2c').innerHTML = '';
  }

  // Q3: city comparison
  const A = CONFIG.CITIES.map((ct) => ({ n: ct.name, m: avg(ct.name).m })).filter((x) => Number.isFinite(x.m));
  A.sort((a, b) => b.m - a.m);
  const me = A.findIndex((x) => x.n === c);
  if (A.length && me >= 0) {
    $('#q3a').innerHTML =
      me === 0
        ? `<b>${c}</b> has the highest average PM2.5 of the ${A.length} cities (<b>${f1(A[0].m)}</b>); next is ${A[1] ? `${A[1].n} (${f1(A[1].m)})` : 'n/a'}.`
        : `<b>${c}</b> ranks <b>#${me + 1} of ${A.length}</b> (${f1(A[me].m)} µg/m³); ${A[0].n} is highest at ${f1(A[0].m)}.`;
    const mx = Math.max(...A.map((x) => x.m));
    $('#q3c').innerHTML = A.map((x, i) => {
      const y = 4 + i * 13;
      const w = Math.max(2, (x.m / mx) * 130);
      return (
        `<text x="0" y="${y + 8}" style="font-size:9.5px;${x.n === c ? 'font-weight:700;fill:var(--ink)' : ''}">${shortCity(x.n)}</text>` +
        `<rect x="82" y="${y}" width="${w.toFixed(1)}" height="10" rx="2" fill="${col(x.m)}" stroke="${x.n === c ? 'var(--ink)' : 'none'}" stroke-width="1.5"/>` +
        `<text x="${(86 + w).toFixed(1)}" y="${y + 8}" style="font-size:9.5px">${f1(x.m)}</text>`
      );
    }).join('');
  } else {
    $('#q3a').textContent = 'No data for this selection.';
    $('#q3c').innerHTML = '';
  }
  if (changed) ['#q1c', '#q2c', '#q3c', '#q1a', '#q2a', '#q3a'].forEach((id) => fadeIn($(id)));
}

/* ============================================================================
   Key Findings (syncs with all filters & weighted means)
   ============================================================================ */
export function insights() {
  const c = S.c;
  const P = DB.P[c];
  const ws = Array(7).fill(0);
  const wn = Array(7).fill(0);
  const ms = Array(12).fill(0);
  const mn = Array(12).fill(0);
  const ys = {};

  const last = DB.meta[DB.days - 1];
  const partLastYr = last.m < 11;
  let dn = 0;
  let a15 = 0;
  let a35 = 0;
  let a55 = 0;

  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    const x = P[d];
    if (x !== x) continue;
    const m = DB.meta[d];
    const obs = DB.O[c][d] || 24;
    dn++;
    if (x > 15) a15++;
    if (x > 35) a35++;
    if (x > 55) a55++;

    ws[m.w] += x * obs;
    wn[m.w] += obs;
    ms[m.m] += x * obs;
    mn[m.m] += obs;

    if (!partLastYr || m.m <= last.m) {
      if (!ys[m.y]) ys[m.y] = [0, 0];
      ys[m.y][0] += x * obs;
      ys[m.y][1] += obs;
    }
  }

  if (!dn) return '<li>No data matches the active filter.</li>';

  const ext = (s, n) => {
    const v = s.map((t, i) => (n[i] ? [i, t / n[i]] : null)).filter(Boolean);
    return [v.reduce((a, b) => (b[1] > a[1] ? b : a)), v.reduce((a, b) => (b[1] < a[1] ? b : a))];
  };

  const [ww, wl] = ext(ws, wn);
  const [mw, ml] = ext(ms, mn);
  const totalObs = wn.reduce((a, b) => a + b, 0);
  const allMean = totalObs ? ws.reduce((a, b) => a + b, 0) / totalObs : NaN;
  const hs = hourStats(c);

  const seas = (ix) => {
    let s = 0;
    let n = 0;
    ix.forEach((i) => {
      s += ms[i];
      n += mn[i];
    });
    return n ? s / n : NaN;
  };
  const cool = seas([11, 0, 1]);
  const warm = seas([5, 6, 7]);

  const items = [];
  if (hs) {
    items.push(
      `<b>Diurnal cycle:</b> Worst hour is <b>${hh(hs[0][0])}</b> (${f1(hs[0][1])} µg/m³); least bad is <b>${hh(hs[1][0])}</b> (${f1(hs[1][1])})${hs[1][1] > 15 ? ', still above WHO 15' : ''}.`
    );
  }
  if (S.row == null) {
    const gapPct = ((ww[1] - wl[1]) / allMean) * 100;
    items.push(
      `<b>Weekday routine:</b> ${DNAME[ww[0]]} averages highest (${f1(ww[1])}) and ${DNAME[wl[0]]} lowest (${f1(wl[1])}) — a ${gapPct.toFixed(0)}% spread (${gapPct < 10 ? 'weekly routine matters little' : 'clear weekday shift'}).`
    );
  }
  if (S.mon == null && !S.season) {
    items.push(
      `<b>Seasonality:</b> Worst month is ${MNAME[mw[0]]} (${f1(mw[1])}); cleanest is ${MNAME[ml[0]]} (${f1(ml[1])}).` +
        (Number.isFinite(cool) && Number.isFinite(warm) ? ` Dec–Feb averages ${f1(cool)} vs ${f1(warm)} in Jun–Aug.` : '')
    );
  }
  items.push(
    `<b>Threshold exceedances:</b> <b>${Math.round((a15 / dn) * 100)}%</b> of days exceed 15 µg/m³ (WHO), <b>${Math.round((a35 / dn) * 100)}%</b> exceed 35, and <b>${Math.round((a55 / dn) * 100)}%</b> exceed 55.`
  );

  const yk = Object.keys(ys).sort();
  if (yk.length > 1) {
    const yrStr = yk
      .map((y, i) => {
        const v = ys[y][0] / ys[y][1];
        if (!i) return `${y}: ${f1(v)}`;
        const prev = ys[yk[i - 1]][0] / ys[yk[i - 1]][1];
        const pct = (v / prev) * 100 - 100;
        return `${y}: ${f1(v)} (${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%)`;
      })
      .join(', ');
    items.push(
      `<b>Year-on-year${partLastYr ? ` (Jan–${MNAME[last.m]})` : ''}:</b> ${yrStr}. Compare cities to check for model shifts.`
    );
  }

  const topWx = CONFIG.ALL_VARS.filter((v) => v[2] === 'weather')
    .map((v) => [v[0], (DB.CR.get(`${c}|daily_mean|${S.cm}|pm2_5|${v[1]}`) || [NaN])[0]])
    .filter((x) => Number.isFinite(x[1]))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (topWx) {
    items.push(
      `<b>Weather link (${cmName()}):</b> ${topWx[0].toLowerCase()} (r = ${topWx[1].toFixed(2)}, daily avg). Higher ${topWx[0].toLowerCase()} coincides with ${topWx[1] < 0 ? 'lower' : 'higher'} PM2.5.`
    );
  }

  return items.map((t) => `<li>${t}</li>`).join('');
}

/* ============================================================================
   Lightweight Cross-Figure Hover Linking (zero SVG rebuilds, 60fps)
   ============================================================================ */
export function highlightCityHover(cityName) {
  document.querySelectorAll('.trend-line').forEach((el) => {
    const match = el.dataset.trendCity === cityName;
    el.style.opacity = match ? '1' : '0.18';
    el.style.strokeWidth = match ? '3.4' : '1.2';
  });
  document.querySelectorAll('#mk g[data-city-hover], #rank .bar[data-city-hover]').forEach((el) => {
    el.style.opacity = el.dataset.cityHover === cityName ? '1' : '0.35';
  });
}

export function highlightCalendarKey(key) {
  const isMonth = key.length === 7;
  const isYear = key.length === 4;
  document.querySelectorAll('#cal .cal-day').forEach((el) => {
    const match = isMonth ? el.dataset.calYm === key : isYear ? el.dataset.calYm.startsWith(key) : el.dataset.calDate === key;
    el.style.stroke = match ? 'var(--ink)' : 'none';
    el.style.strokeWidth = match ? '1.3' : '0';
  });
}

export function highlightHeatmapMatch(rowIdx) {
  document.querySelectorAll('#cal .cal-day').forEach((el) => {
    const val = S.hmMode === 'month' ? Number(el.dataset.calMo) : Number(el.dataset.calDow);
    el.style.stroke = val === rowIdx ? 'var(--ink)' : 'none';
    el.style.strokeWidth = val === rowIdx ? '1.1' : '0';
  });
}

export function clearLinkedHighlights() {
  document.querySelectorAll('.trend-line').forEach((el) => {
    el.style.opacity = '';
    el.style.strokeWidth = '';
  });
  document.querySelectorAll('#mk g[data-city-hover], #rank .bar[data-city-hover]').forEach((el) => {
    el.style.opacity = '';
  });
  document.querySelectorAll('#cal .cal-day').forEach((el) => {
    el.style.stroke = 'none';
    el.style.strokeWidth = '0';
  });
}

/* Hover marker for the daily calendar: a ring on the day, its weekday and month labels emphasised, the rest softened. */
export function highlightCalDay(rect) {
  const svg = $('#cal');
  if (!svg) return;
  const ring = svg.querySelector('#cal-ring');
  svg.querySelectorAll('.cal-dl.hot, .cal-ml.hot').forEach((t) => t.classList.remove('hot'));
  svg.querySelectorAll('.cal-day.hot').forEach((c) => c.classList.remove('hot'));
  if (!rect || !ring) {
    svg.classList.remove('hov');
    if (ring) ring.setAttribute('opacity', '0');
    return;
  }
  svg.classList.add('hov');
  rect.classList.add('hot');
  ring.style.transform = `translate(${rect.getAttribute('x')}px, ${rect.getAttribute('y')}px)`;
  ring.setAttribute('opacity', '1');
  const dl = svg.querySelector(`.cal-dl[data-dow="${rect.dataset.calDow}"]`);
  const ml = svg.querySelector(`.cal-ml[data-mo="${rect.dataset.calMo}"]`);
  if (dl) dl.classList.add('hot');
  if (ml) ml.classList.add('hot');
}
