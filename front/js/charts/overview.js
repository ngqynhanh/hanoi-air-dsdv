import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { fadeIn, flash, setValue } from '../motion.js';
import { heatData, hourStats } from './heat.js';
import { $, MNAME, activeScopeLabel, avg, col, f1, fi, hh, inc, shortCity } from './shared.js';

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
