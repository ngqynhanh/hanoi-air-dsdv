/* Controls chrome, chart drawing and the error banner. */
import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S, YR, hydrateStateFromUrl, initYearRanges, resetState, syncUrlFromState } from '../state.js';
import { $, DNAME, MNAME, brush, calendar, cards, corr, fi, fullRange, heat, hh, insights, map, mapInit, rangeLabel, scatter, lineColor, shortCity, story, trend, trendNames } from '../charts/index.js';
import { fadeIn } from '../motion.js';
import { compareMenu } from '../menu.js';

let cmpMenu = null;

export const ALL_PARTS = {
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

export function renderControlsChrome() {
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
  cmpMenu.sync({
    primary: S.c,
    selected: S.cmp,
    colorFor: (n) => {
      const idx = shownNames.indexOf(n);
      return idx >= 0 ? lineColor(idx) : '';
    },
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

export function draw(parts = ALL_PARTS) {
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

export function setup() {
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
  cmpMenu = compareMenu($('#chips'), {
    cities: CONFIG.CITIES.map((c) => ({ name: c.name, label: shortCity(c.name) })),
    onToggle: (n) => {
      if (n === S.c) return;
      S.cmp.has(n) ? S.cmp.delete(n) : S.cmp.add(n);
      draw({ trend: true, map: true });
    },
    onBulk: (act) => {
      S.cmp = new Set(act === 'all' ? CONFIG.CITIES.map((c) => c.name).filter((n) => n !== S.c) : []);
      draw({ trend: true, map: true });
    },
  });

  const lcSel = $('#landCity');
  if (lcSel) lcSel.innerHTML = CONFIG.CITIES.map((c) => `<option value="${c.name}">${c.name}</option>`).join('');
  const nObs = CONFIG.CITIES.length * DB.days * 24;
  $('#landData').textContent =
    `${CONFIG.ALL_VARS.length} hourly air-quality and weather variables for ${CONFIG.CITIES.length} cities, ${fullRange()} (Vietnam time, UTC+7).`;
  $('#landObs').textContent = `About ${Math.round(nObs / 1000)},000 hourly PM2.5 readings (${CONFIG.CITIES.length} cities × ${fi(DB.days * 24)} hours)`;

  $('#calyr').innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join('');
  mapInit();
}

export function setBanner(text, isError = false) {
  document.querySelectorAll('.banner').forEach((el) => {
    el.classList.toggle('is-error', isError);
    el.textContent = text || '';
    el.hidden = !text;
  });
}
