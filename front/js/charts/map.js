import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { fadeIn, flip, setValue } from '../motion.js';
import { hourStats } from './heat.js';
import { $, avg, col, f1, fi, hh, inc, inkOnRgb, pctCol, rangeLabel, shortCity } from './shared.js';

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

/* Zoom and pan: mouse wheel zooms around the cursor, drag moves, double-click resets.
   Provinces and grid scale with the zoom; markers and labels keep their size and only move. */
const ZMAX = 8;
const Z = { k: 1, x: 0, y: 0 };
const zclamp = () => {
  Z.k = Math.min(ZMAX, Math.max(1, Z.k));
  Z.x = Math.min(0, Math.max(MW - MW * Z.k, Z.x));
  Z.y = Math.min(0, Math.max(MH - MH * Z.k, Z.y));
};
function applyZoom() {
  const svg = $('#mp');
  const layer = svg && svg.querySelector('#mpz');
  if (!layer) return;
  layer.setAttribute('transform', `translate(${Z.x.toFixed(2)},${Z.y.toFixed(2)}) scale(${Z.k.toFixed(4)})`);
  svg.querySelectorAll('.gtx').forEach((t) => {
    t.style.fontSize = `${(9.5 / Z.k).toFixed(2)}px`;
  });
  mkRefs.forEach((m) => {
    m.pos.setAttribute('transform', `translate(${((Z.k - 1) * m.bx + Z.x).toFixed(2)},${((Z.k - 1) * m.by + Z.y).toFixed(2)})`);
  });
  svg.classList.toggle('zoomed', Z.k > 1.001);
}
function svgPoint(svg, e) {
  const m = svg.getScreenCTM();
  if (!m) return null;
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: pt.x, y: pt.y, unit: 1 / m.a };
}
function bindZoom(svg) {
  if (svg.dataset.zoomBound) return;
  svg.dataset.zoomBound = '1';
  svg.addEventListener(
    'wheel',
    (e) => {
      if (!svg.querySelector('#mpz')) return;
      const p = svgPoint(svg, e);
      if (!p) return;
      const k = Math.min(ZMAX, Math.max(1, Z.k * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))));
      if (k === Z.k) return; // already fully in or out: let the page scroll
      e.preventDefault();
      Z.x = p.x - ((p.x - Z.x) * k) / Z.k;
      Z.y = p.y - ((p.y - Z.y) * k) / Z.k;
      Z.k = k;
      zclamp();
      applyZoom();
    },
    { passive: false }
  );
  let drag = null;
  let dragged = false;
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || Z.k <= 1.001) return;
    const p = svgPoint(svg, e);
    if (p) drag = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: Z.x, y: Z.y, unit: p.unit };
    dragged = false;
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.cx;
    const dy = e.clientY - drag.cy;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    if (!dragged) {
      dragged = true;
      svg.setPointerCapture(e.pointerId);
      svg.classList.add('panning');
    }
    Z.x = drag.x + dx * drag.unit;
    Z.y = drag.y + dy * drag.unit;
    zclamp();
    applyZoom();
  });
  const end = () => {
    drag = null;
    svg.classList.remove('panning');
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  // A drag must not also select the city under the pointer
  svg.addEventListener(
    'click',
    (e) => {
      if (dragged) {
        dragged = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );
  svg.addEventListener('dblclick', (e) => {
    e.preventDefault();
    Z.k = 1;
    Z.x = 0;
    Z.y = 0;
    applyZoom();
  });
}

export function mapInit() {
  const svg = $('#mp');
  mkShown = false;
  mkBuilt = false;
  Z.k = 1;
  Z.x = 0;
  Z.y = 0;
  bindZoom(svg);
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
    grid += `<line x1="0" x2="${MW}" y1="${y}" y2="${y}" class="gl"/><text class="gtx" x="6" y="${y - 4}" style="font-size:9.5px;opacity:.7">${la}°N</text>`;
  });
  [104, 108, 112, 116].forEach((lo) => {
    const x = px(lo, 0)[0];
    grid += `<line y1="0" y2="${MH}" x1="${x}" x2="${x}" class="gl"/><text class="gtx" x="${x + 4}" y="${MH - 6}" style="font-size:9.5px;opacity:.7">${lo}°E</text>`;
  });

  svg.setAttribute('viewBox', `0 0 ${MW} ${MH}`);
  svg.innerHTML =
    `<defs>` +
      `<linearGradient id="lg-mean">${[10, 20, 35, 55, 80].map((v, i) => `<stop offset="${i * 25}%" stop-color="${col(v)}"/>`).join('')}</linearGradient>` +
      `<linearGradient id="lg-pct">${[0, 10, 25, 45, 70].map((v, i) => `<stop offset="${i * 25}%" stop-color="${pctCol(v)}"/>`).join('')}</linearGradient>` +
      `<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-opacity=".28"/></filter>` +
    `</defs>` +
    `<rect width="${MW}" height="${MH}" rx="4" fill="var(--sea)"/>` +
    `<g id="mpz"><rect width="${MW}" height="${MH}" fill="none"/>${grid}<g id="pv">${paths}</g></g>` +
    `<g id="mk"></g><g id="mplg"></g>` +
    `<text class="mp-hint" x="${MW - 10}" y="${MH - 22}" text-anchor="end">Scroll to zoom · drag to move · double-click to reset</text>`;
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
      `<g data-c="${c.name}" data-city-hover="${c.name}" tabindex="0" role="button" style="cursor:pointer"><g class="mk-pos">` +
      `<circle class="pulse" cx="${x}" cy="${y}" r="12" style="display:none"/>` +
      `<circle class="mk-halo" cx="${x}" cy="${y}" r="15" fill="var(--surface)" filter="url(#sh)"/>` +
      `<circle class="mk-dot" cx="${x}" cy="${y}" r="12" stroke-width="2.5"/>` +
      `<text class="mk-val" x="${x}" y="${y + 3.5}" text-anchor="middle" style="font-size:10.5px;font-weight:700;pointer-events:none"></text>` +
      `<rect class="mk-lbl" x="${lx}" y="${y - 9}" width="${w}" height="18" rx="3" fill="var(--surface)" fill-opacity=".95"/>` +
      `<text class="mk-name" x="${lx + w / 2}" y="${y + 3.5}" text-anchor="middle" style="font-size:10.5px;fill:var(--ink);pointer-events:none">${nm}</text>` +
      `</g></g>`;
  });
  const mk = $('#mk');
  mk.innerHTML = h;
  mkRefs = new Map();
  mk.querySelectorAll(':scope > g').forEach((g) => {
    const c = CONFIG.CITIES.find((x) => x.name === g.dataset.c);
    const [bx, by] = px(c.lon, c.lat);
    mkRefs.set(g.dataset.c, {
      g,
      pos: g.querySelector('.mk-pos'),
      bx,
      by,
      pulse: g.querySelector('.pulse'),
      halo: g.querySelector('.mk-halo'),
      dot: g.querySelector('.mk-dot'),
      val: g.querySelector('.mk-val'),
      lbl: g.querySelector('.mk-lbl'),
      name: g.querySelector('.mk-name'),
    });
  });
  mkBuilt = true;
  applyZoom();
}

export function map() {
  const isPct = S.metric === 'above55';
  $('#rankSub').textContent = isPct ? 'Share of days above 55 µg/m³ (%)' : 'Average PM2.5 (µg/m³)';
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
