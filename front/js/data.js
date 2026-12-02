/* Data layer:
   DB.meta[d]        {date,y,m,w}   day index d, w: 0 = Monday
   DB.P[city][d]     daily mean PM2.5 (NaN = missing),  DB.O[city][d] hourly observations that day
   DB.HD[city]       [{y,w,h,m,n}]  weekday x hour averages (y = year or 'all')
   DB.CR['city|level|varA|varB'] = [r, n]  (stored both directions) */
const DB = { geo: null, days: 0, meta: [], P: {}, O: {}, HD: {}, HDyears: false, CR: {} };

function csv(text) {
  const L = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/), h = L.shift().split(',').map(s => s.trim());
  return L.map(l => { const c = l.split(','), o = {}; h.forEach((k, i) => o[k] = (c[i] || '').trim()); return o; });
}
const cityOf = s => (CONFIG.CITIES.find(c => c.name.toLowerCase() === (s || '').toLowerCase()) || {}).name;

/* daily.csv rows */
function buildDaily(rows) {
  const k = CONFIG.COLS.daily, dates = [...new Set(rows.map(r => r[k.date]))].sort(), ix = new Map(dates.map((d, i) => [d, i])), n = dates.length;
  if (!n || !(k.mean in rows[0])) throw new Error('daily file needs columns: ' + Object.values(k).join(', '));
  DB.days = n;
  DB.meta = dates.map(s => { const [y, m, d] = s.split('-').map(Number); return { date: s, y, m: m - 1, w: (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7 }; });
  DB.P = {}; DB.O = {};
  CONFIG.CITIES.forEach(c => { DB.P[c.name] = new Float32Array(n).fill(NaN); DB.O[c.name] = new Uint8Array(n); });
  for (const r of rows) { const c = cityOf(r[k.city]); if (!c) continue; const i = ix.get(r[k.date]), v = parseFloat(r[k.mean]); if (isFinite(v)) { DB.P[c][i] = v; DB.O[c][i] = +r[k.n] || 0; } }
}
/* hour_dow_pm25.csv rows */
function buildHD(rows) {
  const k = CONFIG.COLS.hourDow; DB.HD = {}; DB.HDyears = rows.length > 0 && k.year in rows[0];
  CONFIG.CITIES.forEach(c => DB.HD[c.name] = []);
  for (const r of rows) { const c = cityOf(r[k.city]), m = parseFloat(r[k.mean]); if (c && isFinite(m)) DB.HD[c].push({ y: DB.HDyears ? r[k.year] : 'all', w: +r[k.dow], h: +r[k.hour], m, n: +r[k.n] || 0 }); }
}
/* correlations.csv rows */
function buildCorr(rows) {
  const k = CONFIG.COLS.corr; DB.CR = {};
  for (const r of rows) { const c = r[k.city], v = [parseFloat(r[k.r]), +r[k.n]]; DB.CR[`${c}|${r[k.level]}|${r[k.x]}|${r[k.y]}`] = v; DB.CR[`${c}|${r[k.level]}|${r[k.y]}|${r[k.x]}`] = v; }
}
function ingest(t) { buildDaily(csv(t.daily)); buildHD(csv(t.hourDow)); buildCorr(csv(t.corr)); }

async function loadData() {
  const t = {};
  for (const k in CONFIG.FILES) { const url = CONFIG.DATA_DIR + CONFIG.FILES[k], r = await fetch(url); if (!r.ok) throw new Error('Cannot load ' + url + ' (HTTP ' + r.status + ')'); t[k] = await r.text(); }
  try { const g = await fetch(CONFIG.GEO_URL); if (g.ok) DB.geo = await g.json(); } catch (e) { DB.geo = null; } // map outline is optional
  ingest(t); return true;
}
