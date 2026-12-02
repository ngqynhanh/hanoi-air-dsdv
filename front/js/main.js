const S = { c: 'Hanoi', cmp: new Set(CONFIG.COMPARE), r: [0, 0], yr: 'all', agg: 'monthly', row: null, h: null, cv: 'pm2_5', lv: 'daily_mean' };
let YR = {};

function setup() {
  const n = DB.days, ys = [...new Set(DB.meta.map(m => m.y))], last = DB.meta[n - 1];
  YR = { all: [0, n - 1] }; ys.forEach(y => { const ix = DB.meta.map((m, i) => m.y === y ? i : -1).filter(i => i >= 0); YR[y] = [ix[0], ix[ix.length - 1]]; });
  S.r = YR.all; S.yr = 'all'; S.row = S.h = null;
  $('#f-c').textContent = CONFIG.CITIES.length; $('#f-h').textContent = (n * 24).toLocaleString('en-US'); $('#f-v').textContent = CONFIG.ALL_VARS.length;
  $('#city').innerHTML = CONFIG.CITIES.map(c => `<option>${c.name}</option>`).join('');
  $('#cv').innerHTML = CONFIG.ALL_VARS.map(v => `<option value="${v[1]}">${v[0]}${v[2] === 'weather' ? ' (weather)' : ''}</option>`).join('');
  $('#yrs').innerHTML = Object.keys(YR).map(k => `<button data-y="${k}">${k === 'all' ? 'All years' : k + (+k === last.y && last.m < 11 ? ' (Jan–' + MNAME[last.m] + ')' : '')}</button>`).join('');
  mapInit();
  $('#chips').innerHTML = CONFIG.CITIES.map(c => `<button data-t="${c.name}">${short(c.name)}</button>`).join('');
}

function draw() {
  if (!DB.days) return;
  const y = $('#agg').querySelector('[value=yearly]'); y.disabled = S.yr !== 'all'; if (y.disabled && S.agg === 'yearly') S.agg = 'monthly';
  $('#agg').value = S.agg; $('#city').value = S.c;
  document.querySelectorAll('#yrs button').forEach(b => b.classList.toggle('on', b.dataset.y === S.yr));
  document.querySelectorAll('#chips button').forEach(b => { const n = b.dataset.t, on = S.cmp.has(n) || n === S.c; b.classList.toggle('on', on); b.disabled = n === S.c; b.title = n === S.c ? 'Selected city (always shown)' : 'Click to show or hide'; });
  const d = S.r[1] - S.r[0] + 1; $('#stat').textContent = `${d.toLocaleString('en-US')} days in period`;
  $('#active').innerHTML = `<span class="chip">${S.c}</span><span class="chip">${S.yr === 'all' ? 'All years' : S.yr}</span>` + (S.row != null ? `<span class="chip">${DNAME[S.row]}${S.h != null ? ' ' + hh(S.h) : ''} <b data-x="1" title="Clear">×</b></span>` : '');
  heat(); trend(); corr(); map(); cards(); $('#ins').innerHTML = insights();
}

function banner(msg) {
  $('#banner').innerHTML = msg || `<b>Data:</b> ${fullRange()}, Vietnam time (UTC+7), four cities. ${CONFIG.PROVENANCE}.`;
}

/* tooltips: hover on desktop, tap on touch */
const tip = $('#tip');
['pointermove', 'pointerdown'].forEach(ev => document.addEventListener(ev, e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (!t || !t.dataset.tip) { tip.style.display = 'none'; return; }
  tip.textContent = t.dataset.tip; tip.style.display = 'block'; tip.style.left = Math.max(4, Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)) + 'px'; tip.style.top = Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 6) + 'px'; }));

/* theme toggle (light / dark, remembered) */
const root = document.documentElement;
function setTheme(t) { root.dataset.theme = t; try { localStorage.setItem('airlens-theme', t); } catch (e) {} $('#theme').textContent = t === 'dark' ? '☀' : '☾'; }
let t0 = null; try { t0 = localStorage.getItem('airlens-theme'); } catch (e) {}
setTheme(t0 || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');

/* controls */
$('#city').onchange = e => { S.c = e.target.value; draw(); };
$('#agg').onchange = e => { S.agg = e.target.value; draw(); };
$('#cv').onchange = e => { S.cv = e.target.value; draw(); };
$('#lv').onchange = e => { S.lv = e.target.value; draw(); };
$('#yrs').onclick = e => { const y = e.target.dataset.y; if (y) { S.yr = y; S.r = YR[y]; draw(); } };
$('#chips').onclick = e => { const n = e.target.dataset.t; if (!n || n === S.c) return; S.cmp.has(n) ? S.cmp.delete(n) : S.cmp.add(n); draw(); };
$('#hm').onclick = e => { const d = e.target.dataset; if (d.h === undefined) return; const same = S.row === +d.r && S.h === +d.h; S.row = same ? null : +d.r; S.h = same ? null : +d.h; draw(); };
$('#ch').onclick = e => { const v = e.target.dataset.v; if (v) { S.cv = v; draw(); } };
const pick = e => { const t = e.target.closest('[data-c]'); if (t) { S.c = t.dataset.c; draw(); } };
$('#mp').onclick = pick; $('#rank').onclick = pick;
$('#mp').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } };
$('#active').onclick = e => { if (e.target.dataset.x) { S.row = S.h = null; draw(); } };
$('#reset').onclick = () => { S.c = 'Hanoi'; S.cmp = new Set(CONFIG.COMPARE); S.r = YR.all; S.yr = 'all'; S.agg = 'monthly'; S.row = S.h = null; S.cv = 'pm2_5'; S.lv = 'daily_mean'; draw(); };
$('#file').onchange = async e => { try { const t = {};
  for (const f of e.target.files) for (const k in CONFIG.FILES) if (f.name.toLowerCase() === CONFIG.FILES[k].toLowerCase()) t[k] = await f.text();
  if (Object.keys(CONFIG.FILES).some(k => !t[k])) throw new Error('Select all three files: ' + Object.values(CONFIG.FILES).join(', '));
  ingest(t); setup(); banner(); draw(); } catch (err) { banner('<b>Could not read the files:</b> ' + err.message); } };
$('#leg').style.background = `linear-gradient(90deg,${[10, 15, 25, 35, 55, 80].map((v, i) => col(v) + ' ' + i * 20 + '%')})`;

loadData().then(() => { setup(); banner(); draw(); })
  .catch(err => banner(`<b>No data loaded.</b> ${err.message}. Run <code>python -m http.server</code> from the repo root (the folder that contains both <code>data/</code> and <code>FE/</code>) and open <code>http://localhost:8000/</code>. Or use “Load data files” and pick the CSVs from <code>data/dashboard</code>.`));
