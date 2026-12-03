import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { DUR } from '../motion.js';
import { cmName } from './corr.js';
import { $, SEASONS, f1, fi, inc, seasonOfMonth } from './shared.js';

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
  s += `<text x="${L}" y="${T - 4}" style="font-size:10px;fill:var(--ink-2)">PM2.5 (µg/m³)</text>`;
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
