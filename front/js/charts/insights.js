import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { cmName } from './corr.js';
import { hourStats } from './heat.js';
import { DNAME, MNAME, f1, hh, inc } from './shared.js';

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
