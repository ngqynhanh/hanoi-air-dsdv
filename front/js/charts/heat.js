import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { $, DNAME, MNAME, SEASONS, activeScopeLabel, col, f1, fi, hh } from './shared.js';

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
