const $ = s => document.querySelector(s), f1 = v => v.toFixed(1), fi = v => Math.round(v).toLocaleString('en-US');
const DNAME = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], MNAME = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DPL = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const PAL = ['#e69f00', '#cc79a7', '#009e73', '#8a8f98', '#d55e00', '#7a5195'];
const ST = [[10, [42, 157, 111]], [25, [240, 200, 60]], [35, [245, 150, 40]], [55, [215, 60, 50]], [80, [120, 25, 70]]];
const col = v => { if (v <= 10) return `rgb(${ST[0][1]})`; for (let i = 1; i < 5; i++) if (v <= ST[i][0]) { const [a, x] = ST[i - 1], [b, y] = ST[i], t = (v - a) / (b - a); return `rgb(${x.map((k, j) => Math.round(k + (y[j] - k) * t))})`; } return `rgb(${ST[4][1]})`; };
const inc = d => S.row == null || DB.meta[d].w === S.row;      // weekday filter (from heatmap click)
const hh = h => String(h).padStart(2, '0') + ':00';
const short = n => n.replace('Ho Chi Minh City', 'HCMC');
const rangeLabel = () => DB.meta[S.r[0]].date + ' to ' + DB.meta[S.r[1]].date;
const fullRange = () => DB.meta[0].date + ' to ' + DB.meta[DB.days - 1].date;
const VL = k => (CONFIG.ALL_VARS.find(v => v[1] === k) || [k])[0];
function avg(c) { let s = 0, o = 0, t = 0; for (let d = S.r[0]; d <= S.r[1]; d++) { if (!inc(d)) continue; t++; const x = DB.P[c][d]; if (x === x) { s += x * DB.O[c][d]; o += DB.O[c][d]; } } return { m: o ? s / o : NaN, o, t }; }

/* weekday x hour averages from hour_dow_pm25.csv */
function heatData(c) {
  const yrs = DB.HDyears ? new Set(DB.meta.slice(S.r[0], S.r[1] + 1).map(m => String(m.y))) : null;
  const sum = Array.from({ length: 7 }, () => Array(24).fill(0)), cnt = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const r of DB.HD[c] || []) { if (yrs && !yrs.has(r.y)) continue; sum[r.w][r.h] += r.m * r.n; cnt[r.w][r.h] += r.n; }
  return { sum, cnt };
}
const hdRange = () => DB.HDyears ? rangeLabel() : fullRange();

/* heatmap */
function heat() {
  const { sum, cnt } = heatData(S.c), cw = 20, ch = 26, L = 38, T = 16; let s = '';
  for (let h = 0; h < 24; h += 3) s += `<text x="${L + h * cw + cw / 2}" y="11" text-anchor="middle">${h}h</text>`;
  DNAME.forEach((nm, r) => { s += `<text x="${L - 6}" y="${T + r * ch + ch / 2 + 4}" text-anchor="end">${nm}</text>`;
    for (let h = 0; h < 24; h++) { const k = cnt[r][h], pos = `x="${L + h * cw}" y="${T + r * ch}" width="${cw - 1}" height="${ch - 1}"`;
      if (!k) { s += `<rect ${pos} fill="none" stroke="var(--bd)" data-tip="${nm} ${hh(h)}\nNot enough data"/>`; continue; }
      const v = sum[r][h] / k, on = S.row === r && S.h === h;
      s += `<rect ${pos} fill="${col(v)}" ${on ? 'stroke="var(--fg)" stroke-width="2"' : ''} data-r="${r}" data-h="${h}" style="cursor:pointer" data-tip="${nm} ${hh(h)}\n${f1(v)} µg/m³ (average)\n${fi(k)} hourly observations, ${hdRange()}\n${CONFIG.PROVENANCE}"/>`; } });
  $('#hm').setAttribute('viewBox', `0 0 ${L + 24 * cw + 4} ${T + 7 * ch + 4}`); $('#hm').innerHTML = s;
  $('#hnote').innerHTML = (DB.HDyears ? `Averages for ${rangeLabel()}.` : `Averages cover the whole data set (${fullRange()}). The period buttons do not change this chart.`) +
    (S.h != null ? ` <b>Selected: ${DNAME[S.row]} ${hh(S.h)}.</b> The other charts now show ${DPL[S.row]} only.` : '');
}

/* time series + multi-city overlay */
function groups() { const g = new Map(); for (let d = S.r[0]; d <= S.r[1]; d++) { if (!inc(d)) continue; const m = DB.meta[d], k = S.agg === 'daily' ? m.date : S.agg === 'monthly' ? m.date.slice(0, 7) : '' + m.y; if (!g.has(k)) g.set(k, []); g.get(k).push(d); } return [...g]; }
function partial(ds) { if (S.row != null || S.agg === 'daily') return ''; const m = DB.meta[ds[0]], exp = S.agg === 'monthly' ? new Date(Date.UTC(m.y, m.m + 1, 0)).getUTCDate() : (m.y % 4 ? 365 : 366); return ds.length < exp ? ` (partial: ${ds.length} of ${exp} days)` : ''; }
function trend() {
  const G = groups(), names = [S.c, ...[...S.cmp].filter(x => x !== S.c)], svg = $('#tr'), W = 560, H = 240, L = 34, RM = 78, B = 22;
  const ser = names.map(c => G.map(([k, ds]) => { let s = 0, o = 0; for (const d of ds) { const x = DB.P[c][d]; if (x === x) { s += x * DB.O[c][d]; o += DB.O[c][d]; } } return { v: o ? s / o : NaN, o }; }));
  const mx = Math.max(60, ...ser.flat().map(p => p.v).filter(v => v === v)) * 1.08, X = i => L + (G.length > 1 ? i * (W - L - RM) / (G.length - 1) : (W - L - RM) / 2), Y = v => H - B - v / mx * (H - B - 8);
  let s = ''; [15, 35, 55].forEach(t => s += `<line x1="${L}" x2="${W - RM}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--mut)" stroke-dasharray="4 3" opacity=".6"/><text x="${L - 4}" y="${Y(t) + 4}" text-anchor="end">${t}</text>`);
  if (G.length) [0, Math.floor((G.length - 1) / 2), G.length - 1].forEach((i, j) => s += `<text x="${X(i)}" y="${H - 6}" text-anchor="${j === 0 ? 'start' : j === 2 ? 'end' : 'middle'}">${G[i][0]}</text>`);
  const labs = [];
  names.forEach((c, j) => { const color = j === 0 ? 'var(--ac)' : PAL[(j - 1) % PAL.length], pts = ser[j].map((p, i) => p.v === p.v ? [X(i), Y(p.v)] : null).filter(Boolean);
    if (pts.length > 1) s += `<polyline fill="none" stroke="${color}" stroke-width="${j === 0 ? 3 : 1.6}" stroke-linejoin="round" points="${pts.map(q => q.join(',')).join(' ')}"/>`;
    else if (pts.length) s += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="4" fill="${color}"/>`;
    if (pts.length) labs.push({ x: pts[pts.length - 1][0] + 5, y: pts[pts.length - 1][1] + 4, t: short(c), color, b: j === 0 }); });
  labs.sort((a, b) => a.y - b.y).forEach((l, i) => { if (i && l.y < labs[i - 1].y + 12) l.y = labs[i - 1].y + 12; s += `<text x="${l.x}" y="${l.y}" style="fill:${l.color};font-weight:${l.b ? 700 : 400}">${l.t}</text>`; });
  s += `<line id="vl" y1="8" y2="${H - B}" stroke="var(--fg)" opacity="0"/><rect id="ov" x="${L}" y="0" width="${W - L - RM}" height="${H - B}" fill="transparent" data-tip=""/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = s;
  const ov = $('#ov'), vl = $('#vl');
  svg.onpointermove = e => { const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, i = Math.round((x - L) / (W - L - RM) * (G.length - 1)); if (!(i >= 0 && i < G.length)) return;
    vl.setAttribute('x1', X(i)); vl.setAttribute('x2', X(i)); vl.setAttribute('opacity', .5);
    ov.dataset.tip = G[i][0] + partial(G[i][1]) + (S.row != null ? ' · ' + DPL[S.row] + ' only' : '') + '\n' + names.map((c, j) => `${c}: ${ser[j][i].v === ser[j][i].v ? f1(ser[j][i].v) + ' µg/m³' : 'no data'} (${fi(ser[j][i].o)} obs)`).join('\n') + '\n' + CONFIG.PROVENANCE; };
  svg.onpointerleave = () => vl.setAttribute('opacity', 0);
  $('#tcap').textContent = `Average PM2.5 (µg/m³), ${S.agg}${S.row != null ? ', ' + DPL[S.row] + ' only' : ''}. Thick line: ${S.c}. Dashed lines: 15 (WHO), 35 and 55.`;
}

/* correlation heatmap + ranked bars */
const crv = (a, b) => a === b ? [1, null] : (DB.CR[`${S.c}|${S.lv}|${a}|${b}`] || [NaN, 0]);
const cc = r => r === r ? (r >= 0 ? `rgba(215,60,50,${Math.abs(r)})` : `rgba(50,110,200,${Math.abs(r)})`) : 'none';
const lvName = () => S.lv === 'daily_mean' ? 'daily averages' : 'hourly values';
function corr() {
  const G = CONFIG.GRID, n = G.length, cw = 34, L = 76, T = 4; let s = '';
  G.forEach((a, i) => { s += `<text x="${L - 6}" y="${T + i * cw + cw / 2 + 4}" text-anchor="end" ${a[1] === S.cv ? 'style="font-weight:700;fill:var(--fg)"' : ''}>${a[0]}</text><text transform="translate(${L + i * cw + cw / 2 - 3},${T + n * cw + 12}) rotate(45)">${a[0]}</text>`;
    G.forEach((b, j) => { const [r, m] = crv(a[1], b[1]), pos = `x="${L + j * cw}" y="${T + i * cw}" width="${cw - 1}" height="${cw - 1}"`;
      s += `<rect ${pos} fill="var(--bg)"/><rect ${pos} fill="${cc(r)}" stroke="${a[1] === S.cv ? 'var(--fg)' : 'none'}" style="cursor:pointer" data-v="${a[1]}" data-tip="${VL(a[1])} vs ${VL(b[1])}\nr = ${r === r ? r.toFixed(2) : 'n/a'}\n${m ? fi(m) + ' ' + lvName() + ', ' : ''}${fullRange()}\n${CONFIG.PROVENANCE}"/><text x="${L + j * cw + cw / 2 - .5}" y="${T + i * cw + cw / 2 + 3}" text-anchor="middle" style="font-size:8.5px;fill:${Math.abs(r) > .6 ? '#fff' : 'var(--fg)'};pointer-events:none">${r === r ? r.toFixed(2).replace('0.', '.').replace('1.00', '1') : '–'}</text>`; }); });
  $('#ch').setAttribute('viewBox', `0 0 ${L + n * cw + 4} ${T + n * cw + 52}`); $('#ch').innerHTML = s;
  $('#cv').value = S.cv; $('#lv').value = S.lv;
  const rk = CONFIG.ALL_VARS.filter(v => v[1] !== S.cv).map(v => [v, ...crv(S.cv, v[1])]).filter(x => x[1] === x[1]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 10);
  $('#rk').innerHTML = (rk.length ? rk.map(([v, r, m]) => `<div class="bar" style="grid-template-columns:120px 1fr 44px;cursor:default" data-tip="${v[0]} vs ${VL(S.cv)}\nr = ${r.toFixed(2)}\n${fi(m)} ${lvName()}${m < 20000 && S.lv === 'hourly' || m < 1000 && S.lv !== 'hourly' ? ' (fewer than other pairs: data starts later or has gaps)' : ''}\n${CONFIG.PROVENANCE}"><span>${v[0]}${v[2] === 'weather' ? ' <small style="color:var(--mut)">weather</small>' : ''}</span><span><i style="width:${Math.abs(r) * 100}%;background:${r >= 0 ? 'rgb(215,60,50)' : 'rgb(50,110,200)'}"></i></span><span>${Math.round(r * 100)}%</span></div>`).join('') : '<p class="cap">No data for this city.</p>') +
    `<p class="cap">Top 10 for ${S.c}, from ${lvName()}, ${fullRange()}. Red: rises together. Blue: moves opposite.</p>`;
}

/* Vietnam map. Shaded provinces = cities that have data; grey = no data */
const MW = 640, MH = 800, MM = 18;
const merc = (lo, la) => [lo * Math.PI / 180, -Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360))];
const polys = f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
let px = () => [0, 0], MP = null;
const ink = c => { const m = c.match(/\d+/g).map(Number); return .299 * m[0] + .587 * m[1] + .114 * m[2] > 150 ? '#17211c' : '#fff'; };
function mapInit() {
  const svg = $('#mp');
  if (!DB.geo) { svg.innerHTML = `<text x="20" y="40">Map outline not loaded (${CONFIG.GEO_URL}).</text>`; return; }
  const feats = DB.geo.features; // have data = interactive
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  feats.forEach(f => polys(f).forEach(pl => pl.forEach(r => r.forEach(([lo, la]) => { const [a, b] = merc(lo, la); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }))));
  const k = Math.min((MW - 2 * MM) / (x1 - x0), (MH - 2 * MM) / (y1 - y0)), tx = (MW - k * (x0 + x1)) / 2, ty = (MH - k * (y0 + y1)) / 2;
  px = (lo, la) => { const [a, b] = merc(lo, la); return [a * k + tx, b * k + ty]; };
  MP = { names: new Map(DB.geo.features.map(f => [+f.properties.Ma, f.properties.TinhThanh])) };
  const paths = feats.map(f => `<path class="prov" fill-rule="evenodd" data-ma="${+f.properties.Ma}" d="${polys(f).map(pl => pl.map(r => 'M' + r.map(([lo, la]) => px(lo, la).map(v => v.toFixed(1)).join(',')).join('L') + 'Z').join('')).join('')}"/>`).join('');
  let g = ''; [22, 18, 14, 10].forEach(la => { const y = px(100, la)[1]; g += `<line x1="0" x2="${MW}" y1="${y}" y2="${y}" class="gl"/><text x="6" y="${y - 4}" style="font-size:10px;opacity:.7">${la}°N</text>`; });
  [104, 108, 112, 116].forEach(lo => { const x = px(lo, 0)[0]; g += `<line y1="0" y2="${MH}" x1="${x}" x2="${x}" class="gl"/><text x="${x + 4}" y="${MH - 6}" style="font-size:10px;opacity:.7">${lo}°E</text>`; });
  const lg = `<g transform="translate(${MW - 186},16)"><rect width="172" height="74" rx="8" fill="var(--card)" fill-opacity=".92" stroke="var(--bd)"/><text x="10" y="17" style="font-size:10.5px">Average PM2.5 (µg/m³)</text><rect x="10" y="25" width="150" height="9" rx="3" fill="url(#lg)"/>` +
    [[10, '10'], [35, '35'], [55, '55'], [80, '80+']].map(([v, t]) => `<text x="${10 + (v - 10) / 70 * 150}" y="48" text-anchor="${v === 10 ? 'start' : v === 80 ? 'end' : 'middle'}" style="font-size:9.5px">${t}</text>`).join('') +
    `<rect x="10" y="56" width="14" height="10" rx="2" fill="var(--nodata)"/><text x="30" y="65" style="font-size:10px">No data</text></g>`;
  svg.innerHTML = `<defs><linearGradient id="lg">${[10, 20, 35, 55, 80].map((v, i) => `<stop offset="${i * 25}%" stop-color="${col(v)}"/>`).join('')}</linearGradient><filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-opacity=".3"/></filter></defs><rect width="${MW}" height="${MH}" rx="10" fill="var(--sea)"/>${g}<g id="pv">${paths}</g><g id="mk"></g>${lg}`;
}
function map() {
  const A = CONFIG.CITIES.map(c => avg(c.name)), ord = A.map((_, i) => i).filter(i => A[i].m === A[i].m).sort((a, b) => A[b].m - A[a].m), mx = Math.max(...ord.map(i => A[i].m));
  if (DB.geo) {
    const byMa = new Map(CONFIG.CITIES.map((c, i) => [c.ma, i]));
    document.querySelectorAll('#pv .prov').forEach(el => { const ma = +el.dataset.ma, i = byMa.get(ma), nm = MP.names.get(ma);
      if (i === undefined || A[i].m !== A[i].m) { el.style.fill = 'var(--nodata)'; el.removeAttribute('data-c'); el.removeAttribute('data-tip'); el.style.pointerEvents = 'none'; el.classList.remove('sel'); return; }
      const c = CONFIG.CITIES[i], a = A[i]; el.style.fill = col(a.m); el.dataset.c = c.name; el.style.cursor = 'pointer'; el.style.pointerEvents = 'auto';
      el.dataset.tip = `${nm}\n${f1(a.m)} µg/m³ at the ${c.name} point, rank ${ord.indexOf(i) + 1} of ${ord.length}\nThe whole province is shaded, but the value is for the city point only.\n${CONFIG.PROVENANCE}`;
      el.classList.toggle('sel', c.name === S.c); if (c.name === S.c) el.parentNode.appendChild(el); });
    let s = '';
    CONFIG.CITIES.forEach((c, i) => { const a = A[i]; if (a.m !== a.m) return; const [x, y] = px(c.lon, c.lat), on = c.name === S.c, shown = on || S.cmp.has(c.name), cov = Math.min(1, a.o / (a.t * 24 || 1)), r = 10 + 3 * cov, fill = col(a.m), left = c.name === 'Hanoi', nm = short(c.name), w = nm.length * 6 + 12, lx = left ? x - r - 6 - w : x + r + 6;
      s += `<g data-c="${c.name}" tabindex="0" role="button" aria-label="${c.name}, ${f1(a.m)} micrograms per cubic metre" style="cursor:pointer" opacity="${shown ? 1 : .55}" data-tip="${c.name}\n${f1(a.m)} µg/m³, rank ${ord.indexOf(i) + 1} of ${ord.length}\n${fi(a.o)} hourly observations (${(cov * 100).toFixed(0)}% coverage), ${rangeLabel()}\n${CONFIG.PROVENANCE}">` +
        (on ? `<circle class="pulse" cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>` : '') +
        `<circle cx="${x}" cy="${y}" r="${r + 3}" fill="var(--card)" filter="url(#sh)"/><circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${on ? 'var(--fg)' : 'none'}" stroke-width="2.5"/>` +
        `<text x="${x}" y="${y + 4}" text-anchor="middle" style="font-size:11px;font-weight:700;fill:${ink(fill)};pointer-events:none">${Math.round(a.m)}</text>` +
        `<rect x="${lx}" y="${y - 9}" width="${w}" height="18" rx="9" fill="var(--card)" fill-opacity=".94" stroke="var(--bd)"/><text x="${lx + w / 2}" y="${y + 4}" text-anchor="middle" style="font-size:11px;font-weight:${on ? 700 : 500};fill:var(--fg);pointer-events:none">${nm}</text></g>`; });
    $('#mk').innerHTML = s;
  }
  $('#rank').innerHTML = ord.map((i, k) => { const n = CONFIG.CITIES[i].name, on = n === S.c || S.cmp.has(n); return `<div class="bar" data-c="${n}" data-tip="${n}\n${f1(A[i].m)} µg/m³\n${fi(A[i].o)} hourly observations\n${CONFIG.PROVENANCE}"><span>${k + 1}. ${n}</span><span><i style="width:${A[i].m / mx * 100}%;background:${n === S.c ? col(A[i].m) : 'var(--mut)'};opacity:${on ? 1 : .4}"></i></span><span>${Math.round(A[i].m)}</span></div>`; }).join('');
  /* side panel for the selected city (same numbers as the map and cards) */
  const ci = CONFIG.CITIES.findIndex(c => c.name === S.c), a = A[ci], hs = hourStats(S.c); let days = 0, over = 0;
  for (let d = S.r[0]; d <= S.r[1]; d++) { if (!inc(d)) continue; const x = DB.P[S.c][d]; if (x === x) { days++; if (x > CONFIG.WHO) over++; } }
  $('#cityinfo').innerHTML = a.m === a.m ? `<h4>${S.c}</h4><dl><dt>Average PM2.5</dt><dd>${f1(a.m)} µg/m³ (rank ${ord.indexOf(ci) + 1} of ${ord.length})</dd><dt>Worst hour</dt><dd>${hs ? hh(hs[0][0]) + ' (' + f1(hs[0][1]) + ')' : 'n/a'}</dd><dt>Days above WHO 15</dt><dd>${days ? (over / days * 100).toFixed(0) + '%' : 'n/a'}</dd><dt>Province</dt><dd>${MP ? MP.names.get(CONFIG.CITIES[ci].ma) : '–'}</dd></dl>` : '';
}

/* summary cards: current city, period and weekday filter */
function hourStats(c) { const { sum, cnt } = heatData(c), r = S.row == null ? [0, 1, 2, 3, 4, 5, 6] : [S.row], hs = Array(24).fill(0), hn = Array(24).fill(0); r.forEach(w => { for (let h = 0; h < 24; h++) { hs[h] += sum[w][h]; hn[h] += cnt[w][h]; } });
  const v = hs.map((t, h) => hn[h] ? [h, t / hn[h]] : null).filter(Boolean); return v.length ? [v.reduce((a, b) => b[1] > a[1] ? b : a), v.reduce((a, b) => b[1] < a[1] ? b : a)] : null; }
function cards() {
  const c = S.c, P = DB.P[c], ms = Array(12).fill(0), mn = Array(12).fill(0), months = new Set(); let days = 0, over = 0;
  for (let d = S.r[0]; d <= S.r[1]; d++) { if (!inc(d)) continue; const x = P[d]; if (x !== x) continue; const m = DB.meta[d]; days++; if (x > CONFIG.WHO) over++; ms[m.m] += x; mn[m.m]++; months.add(m.y * 12 + m.m); }
  let wm = null; if (months.size > 1) ms.forEach((t, i) => { if (mn[i] && (!wm || t / mn[i] > wm[1])) wm = [i, t / mn[i]]; });
  const a = avg(c), hs = hourStats(c), card = (t, v, note) => `<div class="sc"><small>${t}</small><b>${v}</b><span>${note}</span></div>`, scope = S.row != null ? ` (${DPL[S.row]})` : '';
  $('#cards').innerHTML =
    card('Average PM2.5', a.o ? f1(a.m) + ' µg/m³' : 'n/a', a.o ? `Average of ${fi(a.o)} hourly values, ${(a.o / (a.t * 24) * 100).toFixed(0)}% coverage.` : 'No data for this filter.') +
    card('Days above WHO guideline', days ? (over / days * 100).toFixed(0) + '%' : 'n/a', `Share of days whose average is above ${CONFIG.WHO} µg/m³ (the WHO 24-hour guideline), out of ${fi(days)} days.`) +
    card('Worst hour' + scope, hs ? hh(hs[0][0]) : 'n/a', hs ? `Highest hourly average: ${f1(hs[0][1])} µg/m³. Least bad: ${hh(hs[1][0])} (${f1(hs[1][1])}). ${DB.HDyears ? '' : 'Whole data set.'}` : 'No data.') +
    card('Worst month', wm ? MNAME[wm[0]] : 'n/a', wm ? `Highest month-of-year average: ${f1(wm[1])} µg/m³.` : 'Needs a period covering more than one month.');
}

/* temporal analysis notes, written from the data */
function insights() {
  const c = S.c, P = DB.P[c], ws = Array(7).fill(0), wn = Array(7).fill(0), ms = Array(12).fill(0), mn = Array(12).fill(0), ys = {}, last = DB.meta[DB.days - 1], part = last.m < 11; let dn = 0, a15 = 0, a35 = 0, a55 = 0;
  for (let d = S.r[0]; d <= S.r[1]; d++) { const x = P[d]; if (x !== x) continue; const m = DB.meta[d]; dn++; if (x > 15) a15++; if (x > 35) a35++; if (x > 55) a55++; ws[m.w] += x; wn[m.w]++; ms[m.m] += x; mn[m.m]++;
    if (!part || m.m <= last.m) { (ys[m.y] = ys[m.y] || [0, 0]); ys[m.y][0] += x; ys[m.y][1]++; } }
  if (!dn) return '<li>No data in this period.</li>';
  const ext = (s, n) => { const v = s.map((t, i) => n[i] ? [i, t / n[i]] : null).filter(Boolean); return [v.reduce((a, b) => b[1] > a[1] ? b : a), v.reduce((a, b) => b[1] < a[1] ? b : a)]; };
  const [ww, wl] = ext(ws, wn), [mw, ml] = ext(ms, mn), all = ws.reduce((a, b) => a + b) / wn.reduce((a, b) => a + b), hs = hourStats(c);
  const seas = ix => { let s = 0, n = 0; ix.forEach(i => { s += ms[i]; n += mn[i]; }); return n ? s / n : NaN; }, cool = seas([11, 0, 1]), warm = seas([5, 6, 7]);
  const L = [];
  if (hs) L.push(`<b>Worst hour:</b> ${hh(hs[0][0])} (${f1(hs[0][1])} µg/m³). <b>Least bad:</b> ${hh(hs[1][0])} (${f1(hs[1][1])})${hs[1][1] > 15 ? ', still above the WHO guideline of 15' : ''}. ${DB.HDyears ? '' : 'Hours cover the whole data set.'}`);
  L.push(`<b>Weekdays:</b> ${DNAME[ww[0]]} is highest (${f1(ww[1])}) and ${DNAME[wl[0]]} lowest (${f1(wl[1])}). The gap is ${((ww[1] - wl[1]) / all * 100).toFixed(0)}% of the average, so ${(ww[1] - wl[1]) / all < .1 ? 'the weekly routine matters little' : 'the weekly routine matters'}.`);
  L.push(`<b>Worst month:</b> ${MNAME[mw[0]]} (${f1(mw[1])}); best: ${MNAME[ml[0]]} (${f1(ml[1])}).` + (cool === cool && warm === warm ? ` Dec–Feb averages ${f1(cool)} against ${f1(warm)} in Jun–Aug.` : ''));
  L.push(`<b>Days over limits:</b> ${(a15 / dn * 100).toFixed(0)}% of days are above 15 µg/m³ (WHO), ${(a35 / dn * 100).toFixed(0)}% above 35 and ${(a55 / dn * 100).toFixed(0)}% above 55.`);
  const yk = Object.keys(ys).sort(); if (yk.length > 1) L.push(`<b>Year by year${part ? ' (Jan–' + MNAME[last.m] + ' only, so years compare fairly)' : ''}:</b> ` + yk.map((y, i) => { const v = ys[y][0] / ys[y][1]; return `${y}: ${f1(v)}` + (i ? ` (${(v / (ys[yk[i - 1]][0] / ys[yk[i - 1]][1]) * 100 - 100 >= 0 ? '+' : '')}${(v / (ys[yk[i - 1]][0] / ys[yk[i - 1]][1]) * 100 - 100).toFixed(0)}%)` : ''); }).join(', ') + '. If every city moves the same way, a model change is possible; compare the cities.');
  const w = CONFIG.ALL_VARS.filter(v => v[2] === 'weather').map(v => [v[0], (DB.CR[`${c}|daily_mean|pm2_5|${v[1]}`] || [NaN])[0]]).filter(x => x[1] === x[1]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (w) L.push(`<b>Weather link:</b> the weather factor that moves most with PM2.5 here is ${w[0].toLowerCase()} (r = ${w[1].toFixed(2)}, daily averages). Higher ${w[0].toLowerCase()} goes with ${w[1] < 0 ? 'lower' : 'higher'} PM2.5. This is a pattern, not proof of cause.`);
  return L.map(t => `<li>${t}</li>`).join('');
}
