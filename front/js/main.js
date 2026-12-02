import { CONFIG } from './config.js';
import { DB, ingest, loadData } from './data.js';
import {
  S,
  YR,
  hydrateStateFromUrl,
  initYearRanges,
  resetState,
  syncUrlFromState,
} from './state.js';
import {
  $,
  DNAME,
  MNAME,
  brush,
  calendar,
  cards,
  activeScopeLabel,
  clearLinkedHighlights,
  col,
  corr,
  fi,
  fullRange,
  heat,
  hh,
  highlightCalendarKey,
  highlightCityHover,
  highlightHeatmapMatch,
  insights,
  map,
  mapInit,
  rangeLabel,
  scatter,
  lineColor,
  shortCity,
  story,
  trend,
  trendNames,
} from './charts.js';
import { DUR, cancelTween, fadeIn, lerp, reduced, tween } from './motion.js';
import { createTour } from './tour.js';

const ALL_PARTS = {
  brush: true,
  heat: true,
  trend: true,
  cal: true,
  corr: true,
  scatter: true,
  map: true,
  cards: true,
  insights: true,
};

const VIEW_TITLES = {
  overview: '',
  timing: '1. When is the air worst?',
  trends: '2. Is it getting worse?',
  cities: '3. How do the cities compare?',
  weather: '4. What moves with PM2.5?',
  all: 'All views',
};

function renderControlsChrome() {
  const daysInRange = S.r[1] - S.r[0] + 1;
  const hrsInRange = daysInRange * 24;

  // Apply active workspace view tab
  const mainEl = $('#workspace');
  if (mainEl) mainEl.dataset.tab = S.tab;
  document.documentElement.dataset.view = S.tab;
  document.querySelectorAll('#tabs button').forEach((b) => {
    const active = b.dataset.tab === S.tab;
    b.classList.toggle('on', active);
    b.setAttribute('aria-selected', String(active));
    b.tabIndex = active ? 0 : -1;
  });
  if (mainEl) mainEl.setAttribute('aria-labelledby', `tab-${S.tab}`);
  const wsEl = $('#shell');
  if (wsEl) wsEl.dataset.view = S.tab;
  $('#viewTitle').textContent = VIEW_TITLES[S.tab] || '';
  $('#vtCity').textContent = S.c;
  $('#vtPeriod').textContent = rangeLabel();
  const scopeParts = [
    S.season,
    S.row != null ? DNAME[S.row] : '',
    S.mon != null ? MNAME[S.mon] : '',
    S.h != null ? `${hh(S.h)} (highlight only)` : '',
    S.whoHighlight ? 'days above WHO 15' : '',
  ].filter(Boolean);
  $('#vtScope').textContent = scopeParts.length ? scopeParts.join(', ') : 'None';
  const lc = $('#landCity');
  if (lc) lc.value = S.c;

  // Disable yearly aggregation if selection spans <= 1 year or < 366 days
  const yearlyOpt = $('#agg').querySelector('[value="yearly"]');
  const disableYearly = S.yr !== 'all' && daysInRange < 366;
  yearlyOpt.disabled = disableYearly;
  if (disableYearly && S.agg === 'yearly') S.agg = 'monthly';

  $('#agg').value = S.agg;
  $('#city').value = S.c;

  document.querySelectorAll('#yrs button').forEach((b) => {
    b.classList.toggle('on', b.dataset.y === S.yr);
  });

  const shownNames = trendNames();
  document.querySelectorAll('#chips button').forEach((b) => {
    const n = b.dataset.t;
    const idx = shownNames.indexOf(n);
    if (idx >= 0) b.style.setProperty('--chip-c', lineColor(idx));
    else b.style.removeProperty('--chip-c');
    const on = S.cmp.has(n) || n === S.c;
    b.classList.toggle('on', on);
    b.disabled = n === S.c;
    b.title = n === S.c ? 'Selected city (always shown)' : 'Click to toggle comparison line';
  });

  document.querySelectorAll('#hmMode button').forEach((b) => {
    b.classList.toggle('on', b.dataset.hm === S.hmMode);
  });

  document.querySelectorAll('#hmScale button').forEach((b) => {
    b.classList.toggle('on', b.dataset.hs === S.hmScale);
  });

  document.querySelectorAll('#thrGroup button').forEach((b) => {
    b.classList.toggle('on', S.thr.has(Number(b.dataset.thr)));
  });

  document.querySelectorAll('#metricToggle button').forEach((b) => {
    b.classList.toggle('on', b.dataset.metric === S.metric);
  });

  $('#stat').textContent = `${hrsInRange.toLocaleString('en-US')}h · ${daysInRange.toLocaleString('en-US')}d`;

  const chips = [`<span class="chip chip-primary">${S.c}</span>`];
  if (S.yr === 'custom') {
    chips.push(
      `<span class="chip">${DB.meta[S.r[0]].date} → ${DB.meta[S.r[1]].date} <button type="button" data-clear="yr" title="Reset range">×</button></span>`
    );
  } else if (S.yr !== 'all') {
    chips.push(
      `<span class="chip">${S.yr} <button type="button" data-clear="yr" title="Show all years">×</button></span>`
    );
  }
  if (S.season) {
    chips.push(
      `<span class="chip">${S.season} <button type="button" data-clear="season" title="Clear season">×</button></span>`
    );
  }
  if (S.row != null) {
    chips.push(
      `<span class="chip">${DNAME[S.row]} <button type="button" data-clear="row" title="Clear weekday">×</button></span>`
    );
  }
  if (S.mon != null) {
    chips.push(
      `<span class="chip">${MNAME[S.mon]} <button type="button" data-clear="mon" title="Clear month">×</button></span>`
    );
  }
  if (S.h != null) {
    chips.push(
      `<span class="chip chip-ghost" title="The hour is only highlighted on the heatmap; other charts are not filtered by hour">${hh(S.h)} <em>highlight only</em> <button type="button" data-clear="h" title="Clear hour highlight">×</button></span>`
    );
  }
  if (S.whoHighlight) {
    chips.push(
      `<span class="chip">&gt;15 WHO <button type="button" data-clear="who" title="Clear WHO spotlight">×</button></span>`
    );
  }
  $('#active').innerHTML = chips.join('');
}

function draw(parts = ALL_PARTS) {
  if (!DB.days) return;
  renderControlsChrome();
  if (parts.brush) brush();
  if (parts.heat) heat();
  if (parts.trend) trend();
  if (parts.cal) calendar();
  if (parts.corr) corr();
  if (parts.scatter) scatter();
  if (parts.map) map();
  if (parts.cards) {
    cards();
    story();
  }
  if (parts.insights) {
    const html = insights();
    if ($('#ins').innerHTML !== html) {
      $('#ins').innerHTML = html;
      fadeIn($('#ins'));
    }
  }
  syncUrlFromState();
  try {
    localStorage.setItem('airlens-city', S.c);
  } catch {
    /* ignore */
  }
  document.body.classList.remove('loading');
}

function setup() {
  const n = DB.days;
  const years = initYearRanges(DB.meta);
  const last = DB.meta[n - 1];

  resetState(DB.meta);
  hydrateStateFromUrl(DB.meta);
  // "This is about me" (9.6): reopen on the city the reader looked at last time
  if (!new URLSearchParams(location.search).has('city')) {
    try {
      const saved = localStorage.getItem('airlens-city');
      if (saved && CONFIG.CITIES.some((c) => c.name === saved)) S.c = saved;
    } catch {
      /* ignore */
    }
  }

  $('#city').innerHTML = CONFIG.CITIES.map((c) => `<option value="${c.name}">${c.name}</option>`).join('');
  $('#cv').innerHTML = CONFIG.ALL_VARS.map(
    (v) => `<option value="${v[1]}">${v[0]}${v[2] === 'weather' ? ' (weather)' : ''}</option>`
  ).join('');
  $('#yrs').innerHTML = Object.keys(YR)
    .map(
      (k) =>
        `<button type="button" data-y="${k}">${
          k === 'all'
            ? 'All'
            : k + (+k === last.y && last.m < 11 ? ` (Jan–${MNAME[last.m]})` : '')
        }</button>`
    )
    .join('');
  $('#chips').innerHTML = CONFIG.CITIES.map(
    (c) => `<button type="button" data-t="${c.name}">${shortCity(c.name)}</button>`
  ).join('');

  const lcSel = $('#landCity');
  if (lcSel) lcSel.innerHTML = CONFIG.CITIES.map((c) => `<option value="${c.name}">${c.name}</option>`).join('');
  const nObs = CONFIG.CITIES.length * DB.days * 24;
  $('#landData').textContent =
    `${CONFIG.ALL_VARS.length} hourly air-quality and weather variables for ${CONFIG.CITIES.length} cities, ${fullRange()} (Vietnam time, UTC+7).`;
  $('#landObs').textContent = `About ${Math.round(nObs / 1000)},000 hourly PM2.5 readings (${CONFIG.CITIES.length} cities × ${fi(DB.days * 24)} hours)`;

  $('#calyr').innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join('');
  mapInit();
}

function setBanner(text, isError = false) {
  document.querySelectorAll('.banner').forEach((el) => {
    el.classList.toggle('is-error', isError);
    el.textContent = text || '';
    el.hidden = !text;
  });
}

/* ============================================================================
   Tooltips (hover on desktop, tap on touch)
   ============================================================================ */
const tip = $('#tip');
['pointermove', 'pointerdown'].forEach((ev) => {
  document.addEventListener(ev, (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t || !t.dataset.tip) {
      tip.classList.remove('show');
      return;
    }
    tip.textContent = t.dataset.tip;
    tip.classList.add('show');
    const left = Math.max(8, Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 10));
    const top = Math.max(8, Math.min(e.clientY + 14, window.innerHeight - tip.offsetHeight - 8));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  });
});

/* ============================================================================
   Theme toggle
   ============================================================================ */
const root = document.documentElement;
function setTheme(t) {
  root.dataset.theme = t;
  try {
    localStorage.setItem('airlens-theme', t);
  } catch {
    /* ignore */
  }
  $('#theme').textContent = t === 'dark' ? '☀' : '☾';
  $('#theme').title = t === 'dark' ? 'Switch to light paper theme' : 'Switch to dark ink theme';
}
let savedTheme = null;
try {
  savedTheme = localStorage.getItem('airlens-theme');
} catch {
  /* ignore */
}
setTheme(savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');

/* ============================================================================
   How-to-read Modal Dialog
   ============================================================================ */
const guideModal = $('#guideModal');
$('#openNotes')?.addEventListener('click', () => guideModal?.showModal());
$('#closeGuide')?.addEventListener('click', () => guideModal?.close());
guideModal?.addEventListener('click', (e) => {
  if (e.target === guideModal) guideModal.close();
});

/* ============================================================================
   F2: Brushable timeline drag (handles + window pan)
   ============================================================================ */
const brushSvg = $('#brush');
let dragMode = null; // 'start' | 'end' | 'window'
let dragOriginDay = 0;
let dragOriginRange = [0, 0];
let brushRaf = null;

function dayFromClientX(clientX) {
  const rect = brushSvg.getBoundingClientRect();
  const norm = Math.max(0, Math.min(1, (clientX - rect.left - 8) / Math.max(1, rect.width - 16)));
  return Math.round(norm * (DB.days - 1));
}

brushSvg?.addEventListener('pointerdown', (e) => {
  if (!DB.days) return;
  const h = e.target.closest('[data-handle]');
  if (!h) return;
  cancelTween('snap');
  dragMode = h.dataset.handle;
  dragOriginDay = dayFromClientX(e.clientX);
  dragOriginRange = [...S.r];
  brushSvg.setPointerCapture(e.pointerId);
  e.preventDefault();
});

brushSvg?.addEventListener('pointermove', (e) => {
  if (!dragMode) return;
  const d = dayFromClientX(e.clientX);
  if (dragMode === 'start') {
    S.r[0] = Math.min(d, S.r[1] - 1);
  } else if (dragMode === 'end') {
    S.r[1] = Math.max(d, S.r[0] + 1);
  } else if (dragMode === 'window') {
    const span = dragOriginRange[1] - dragOriginRange[0];
    let delta = d - dragOriginDay;
    if (dragOriginRange[0] + delta < 0) delta = -dragOriginRange[0];
    if (dragOriginRange[1] + delta > DB.days - 1) delta = DB.days - 1 - dragOriginRange[1];
    S.r = [dragOriginRange[0] + delta, dragOriginRange[0] + delta + span];
  }
  S.yr = 'custom';
  if (!brushRaf) {
    brushRaf = requestAnimationFrame(() => {
      brushRaf = null;
      draw({
        brush: true,
        heat: true,
        trend: true,
        cal: true,
        scatter: true,
        map: true,
        cards: true,
        insights: true,
      });
    });
  }
});

const FULL_BRUSH = { brush: true, heat: true, trend: true, cal: true, scatter: true, map: true, cards: true, insights: true };

function monthStart(d) {
  const m = DB.meta[d];
  let i = d;
  while (i > 0 && DB.meta[i - 1].y === m.y && DB.meta[i - 1].m === m.m) i--;
  return i;
}
function monthEnd(d) {
  const m = DB.meta[d];
  let i = d;
  while (i < DB.days - 1 && DB.meta[i + 1].y === m.y && DB.meta[i + 1].m === m.m) i++;
  return i;
}

// Snap the released window to the nearest month boundaries, animated (6.4)
function snapBrush() {
  const [a, b] = S.r;
  const s1 = monthStart(a);
  const s2 = Math.min(monthEnd(a) + 1, DB.days - 1);
  const e1 = monthEnd(b);
  const e2 = Math.max(monthStart(b) - 1, 0);
  const s = Math.abs(a - s1) <= Math.abs(s2 - a) ? s1 : s2;
  const e = Math.abs(b - e1) <= Math.abs(e2 - b) ? e1 : e2;
  if (e <= s || (s === a && e === b)) return;
  tween(
    'snap',
    DUR.base,
    (t) => {
      S.r = [Math.round(lerp(a, s, t)), Math.round(lerp(b, e, t))];
      brush();
    },
    () => {
      S.r = [s, e];
      draw(FULL_BRUSH);
    }
  );
}

const stopBrush = () => {
  if (!dragMode) return;
  dragMode = null;
  if (S.yr === 'custom') snapBrush();
};
brushSvg?.addEventListener('pointerup', stopBrush);
brushSvg?.addEventListener('pointercancel', stopBrush);

/* ============================================================================
   Workspace Tab Navigation & Controls
   ============================================================================ */
function setTab(tab) {
  if (tab === S.tab) return;
  const apply = () => {
    S.tab = tab;
    renderControlsChrome();
    syncUrlFromState();
  };
  if (document.startViewTransition && !reduced()) {
    root.classList.add('vt');
    const vt = document.startViewTransition(apply);
    vt.finished.finally(() => root.classList.remove('vt'));
  } else {
    apply();
    const panel = $('#workspace');
    if (panel.animate && !reduced()) panel.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: DUR.base, easing: 'ease-out' });
  }
  window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
}

$('#tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tab]');
  if (!btn) return;
  setTab(btn.dataset.tab);
});

$('#tabs')?.addEventListener('keydown', (e) => {
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
  if (!keys.includes(e.key)) return;
  const btns = [...document.querySelectorAll('#tabs [data-tab]')];
  const i = btns.findIndex((b) => b.dataset.tab === S.tab);
  let n = i;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % btns.length;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + btns.length) % btns.length;
  else if (e.key === 'Home') n = 0;
  else n = btns.length - 1;
  e.preventDefault();
  setTab(btns[n].dataset.tab);
  btns[n].focus();
});

$('#jumpMap')?.addEventListener('click', () => setTab('cities'));

/* Landing page hand-offs into the explorer */
$('#brandHome')?.addEventListener('click', (e) => {
  e.preventDefault();
  setTab('overview');
});
$('#exploreBtn')?.addEventListener('click', () => setTab('timing'));

document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.go)));
$('#landCity')?.addEventListener('change', (e) => {
  S.c = e.target.value;
  draw(ALL_PARTS);
});

$('#city').onchange = (e) => {
  S.c = e.target.value;
  draw(ALL_PARTS);
};

$('#agg').onchange = (e) => {
  S.agg = e.target.value;
  draw({ trend: true });
};

$('#yrs').onclick = (e) => {
  const y = e.target.dataset.y;
  if (!y || !YR[y]) return;
  S.yr = y;
  S.r = [...YR[y]];
  if (y !== 'all') S.calYr = Number(y);
  draw({
    brush: true,
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
};

$('#chips').onclick = (e) => {
  const n = e.target.dataset.t;
  if (!n || n === S.c) return;
  S.cmp.has(n) ? S.cmp.delete(n) : S.cmp.add(n);
  draw({ trend: true, map: true });
};

$('#hmMode').onclick = (e) => {
  const m = e.target.dataset.hm;
  if (!m || m === S.hmMode) return;
  S.hmMode = m;
  S.row = null;
  S.mon = null;
  draw({
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
};

$('#hmScale').onclick = (e) => {
  const m = e.target.dataset.hs;
  if (!m || m === S.hmScale) return;
  S.hmScale = m;
  draw({ heat: true });
};

$('#thrGroup').onclick = (e) => {
  const v = Number(e.target.dataset.thr);
  if (!v) return;
  S.thr.has(v) ? S.thr.delete(v) : S.thr.add(v);
  draw({ trend: true });
};

/* ============================================================================
   Cross-Figure Click & Hover Brushing/Linking
   ============================================================================ */
// Trend zoom & label city select
$('#tr')?.addEventListener('airlens:zoom-range', (e) => {
  const { start, end } = e.detail;
  S.yr = 'custom';
  S.r = [start, end];
  if (S.agg === 'yearly') S.agg = 'monthly';
  else if (S.agg === 'monthly') S.agg = 'daily';
  draw({
    brush: true,
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
});

$('#tr')?.addEventListener('click', (e) => {
  const lbl = e.target.closest('.trend-label[data-c]');
  if (lbl) {
    S.c = lbl.dataset.c;
    draw(ALL_PARTS);
  }
});

// Heatmap click-to-filter + hover-link to Calendar
$('#hm').onclick = (e) => {
  const rowBtn = e.target.closest('[data-row-btn]');
  if (rowBtn) {
    const r = Number(rowBtn.dataset.rowBtn);
    if (S.hmMode === 'month') S.mon = S.mon === r ? null : r;
    else S.row = S.row === r ? null : r;
    draw({ heat: true, trend: true, cal: true, scatter: true, map: true, cards: true, insights: true });
    return;
  }
  const hourBtn = e.target.closest('[data-hour-btn]');
  if (hourBtn) {
    const h = Number(hourBtn.dataset.hourBtn);
    S.h = S.h === h ? null : h;
    draw({ heat: true, cards: true });
    return;
  }
  const cell = e.target.closest('[data-h]');
  if (!cell || cell.classList.contains('nodata')) return;
  const r = Number(cell.dataset.r);
  const h = Number(cell.dataset.h);
  const activeR = S.hmMode === 'month' ? S.mon : S.row;
  const same = activeR === r && S.h === h;
  if (S.hmMode === 'month') S.mon = same ? null : r;
  else S.row = same ? null : r;
  S.h = same ? null : h;
  draw({ heat: true, trend: true, cal: true, scatter: true, map: true, cards: true, insights: true });
};

$('#hm').addEventListener('pointerover', (e) => {
  const t = e.target.closest('[data-hm-hover]');
  if (t) highlightHeatmapMatch(Number(t.dataset.hmHover));
});
$('#hm').addEventListener('pointerleave', clearLinkedHighlights);

// Calendar year & click-to-zoom month (F11)
$('#calyr').onchange = (e) => {
  S.calYr = Number(e.target.value);
  draw({ cal: true });
};

$('#cal').onclick = (e) => {
  const t = e.target.closest('[data-cal-month]');
  if (!t || t.classList.contains('nodata')) return;
  const mo = Number(t.dataset.calMonth);
  const yr = S.calYr;
  let first = -1;
  let last = -1;
  for (let d = 0; d < DB.days; d++) {
    if (DB.meta[d].y === yr && DB.meta[d].m === mo) {
      if (first === -1) first = d;
      last = d;
    }
  }
  if (first !== -1) {
    S.yr = 'custom';
    S.r = [first, last];
    S.agg = 'daily';
    draw({
      brush: true,
      heat: true,
      trend: true,
      cal: true,
      scatter: true,
      map: true,
      cards: true,
      insights: true,
    });
  }
};

// Correlations + Progressive 13x13 matrix + Weather Scatter + Season cross-filter
const wxKeys = new Set(CONFIG.WEATHER_DAILY.map((w) => w[0]));
$('#cv').onchange = (e) => {
  S.cv = e.target.value;
  if (wxKeys.has(S.cv)) S.wx = S.cv;
  draw({ corr: true, scatter: true });
};
$('#lv').onchange = (e) => {
  S.lv = e.target.value;
  draw({ corr: true });
};
$('#cm').onchange = (e) => {
  S.cm = e.target.value;
  draw({ corr: true, scatter: true, insights: true });
};
$('#toggleMatrix')?.addEventListener('click', () => {
  S.showMatrix = !S.showMatrix;
  draw({ corr: true });
});

const pickCorrVar = (e) => {
  const el = e.target.closest('[data-v]');
  if (!el) return;
  S.cv = el.dataset.v;
  if (wxKeys.has(S.cv)) S.wx = S.cv;
  draw({ corr: true, scatter: true });
};
$('#ch')?.addEventListener('click', pickCorrVar);
$('#rk').onclick = pickCorrVar;

$('#wxpills').onclick = (e) => {
  const btn = e.target.closest('[data-wx]');
  if (!btn) return;
  S.wx = btn.dataset.wx;
  draw({ corr: true, scatter: true });
};

$('#seasonPills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-season]');
  if (!btn) return;
  const se = btn.dataset.season;
  S.season = S.season === se ? null : se;
  if (S.season) S.hmMode = 'month';
  draw({
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
});

$('#sc')?.addEventListener('pointerover', (e) => {
  const pt = e.target.closest('[data-sc-date]');
  if (pt) highlightCalendarKey(pt.dataset.scDate);
});
$('#sc')?.addEventListener('pointerleave', clearLinkedHighlights);

// City Ranking / Map metric toggle + Hover-linking across Map, Ranking & Trend
$('#metricToggle').onclick = (e) => {
  const m = e.target.dataset.metric;
  if (!m || m === S.metric) return;
  S.metric = m;
  draw({ map: true });
};

const pickCity = (e) => {
  const t = e.target.closest('[data-c]');
  if (t) {
    S.c = t.dataset.c;
    draw(ALL_PARTS);
  }
};
$('#mp').onclick = pickCity;
$('#rank').onclick = pickCity;
$('#mp').onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    pickCity(e);
  }
};

document.addEventListener('pointerover', (e) => {
  const t = e.target.closest && e.target.closest('[data-city-hover]');
  if (t) highlightCityHover(t.dataset.cityHover);
});
document.addEventListener('pointerout', (e) => {
  const t = e.target.closest && e.target.closest('[data-city-hover]');
  if (t && !t.contains(e.relatedTarget)) clearLinkedHighlights();
});

// F8: Clickable summary cards
const handleCardAction = (el) => {
  const action = el.dataset.card;
  if (!action) return;
  if (action === 'who') {
    S.whoHighlight = !S.whoHighlight;
    if (S.whoHighlight) S.thr.add(15);
    if (S.tab === 'cities' || S.tab === 'weather') S.tab = 'timing';
    draw({ trend: true, cal: true, cards: true });
  } else if (action === 'hour') {
    const hv = Number(el.dataset.hourVal);
    S.h = S.h === hv ? null : hv;
    if (S.tab === 'cities' || S.tab === 'weather' || S.tab === 'trends') S.tab = 'timing';
    draw({ heat: true, cards: true });
  } else if (action === 'month') {
    const mv = Number(el.dataset.monthVal);
    S.hmMode = 'month';
    S.row = null;
    S.mon = S.mon === mv ? null : mv;
    if (S.tab === 'cities' || S.tab === 'weather' || S.tab === 'trends') S.tab = 'timing';
    draw({
      heat: true,
      trend: true,
      cal: true,
      scatter: true,
      map: true,
      cards: true,
      insights: true,
    });
  }
};
$('#cards').onclick = (e) => {
  const card = e.target.closest('[data-card]');
  if (card) handleCardAction(card);
};
$('#cards').onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    const card = e.target.closest('[data-card]');
    if (card) {
      e.preventDefault();
      handleCardAction(card);
    }
  }
};

// F9: Dismiss individual filter chips, Reset, Copy shareable link
$('#active').onclick = (e) => {
  const btn = e.target.closest('[data-clear]');
  if (!btn) return;
  const what = btn.dataset.clear;
  if (what === 'yr') {
    S.yr = 'all';
    S.r = [...YR.all];
  } else if (what === 'row') S.row = null;
  else if (what === 'mon') S.mon = null;
  else if (what === 'season') S.season = null;
  else if (what === 'h') S.h = null;
  else if (what === 'who') S.whoHighlight = false;
  draw({
    brush: true,
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
};

$('#reset').onclick = () => {
  resetState(DB.meta);
  draw(ALL_PARTS);
};

$('#copyLink')?.addEventListener('click', async () => {
  const btn = $('#copyLink');
  syncUrlFromState();
  try {
    await navigator.clipboard.writeText(window.location.href);
    btn.textContent = 'Copied!';
    setTimeout(() => {
      btn.textContent = 'Copy link';
    }, 1500);
  } catch {
    prompt('Copy shareable URL:', window.location.href);
  }
});

// Guided tour: cursor + spotlight; every change is rolled back when it ends
const snapshotState = () => ({ ...S, cmp: new Set(S.cmp), thr: new Set(S.thr), r: [...S.r] });
const tour = createTour({
  ready: () => !!DB.days,
  getTab: () => S.tab,
  setTab,
  snapshot: snapshotState,
  restore: (snap) => {
    Object.assign(S, snap, { cmp: new Set(snap.cmp), thr: new Set(snap.thr), r: [...snap.r] });
    draw(ALL_PARTS);
  },
  setRange: (f0, f1) => {
    S.yr = 'custom';
    S.r = [Math.round(f0 * (DB.days - 1)), Math.round(f1 * (DB.days - 1))];
    draw(FULL_BRUSH);
  },
});
$('#openGuide')?.addEventListener('click', () => tour.start());
$('#landGuide')?.addEventListener('click', () => tour.start());

// Offline CSV loader
$('#file').onchange = async (e) => {
  try {
    const texts = {};
    for (const f of e.target.files) {
      for (const k of Object.keys(CONFIG.FILES)) {
        if (f.name.toLowerCase() === CONFIG.FILES[k].toLowerCase()) texts[k] = await f.text();
      }
    }
    if (['daily', 'hourDow', 'corr'].some((k) => !texts[k])) {
      throw new Error('Select daily.csv, hour_dow_pm25.csv, correlations.csv (and optionally hour_month_pm25.csv)');
    }
    ingest(texts);
    setup();
    setBanner();
    draw(ALL_PARTS);
  } catch (err) {
    setBanner(`Could not read files: ${err.message}`, true);
  }
};

$('#leg').style.background = `linear-gradient(90deg,${[10, 15, 25, 35, 55, 80]
  .map((v, i) => `${col(v)} ${i * 20}%`)
  .join(',')})`;

loadData()
  .then(() => {
    setup();
    setBanner();
    draw(ALL_PARTS);
  })
  .catch((err) => {
    document.body.classList.remove('loading');
    setBanner(
      `No data loaded (${err.message}). Run "python3 -m http.server 8000" from the repo root and open http://127.0.0.1:8000/ — or use "Load CSVs".`,
      true
    );
  });
