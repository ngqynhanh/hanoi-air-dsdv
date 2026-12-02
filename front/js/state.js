import { CONFIG } from './config.js';

export const S = {
  tab: 'overview', // 'overview' | 'timing' | 'trends' | 'cities' | 'weather' | 'all'
  c: 'Hanoi',
  cmp: new Set(CONFIG.COMPARE),
  r: [0, 0],
  yr: 'all', // 'all' | '2023' | ... | 'custom'
  agg: 'monthly', // 'daily' | 'monthly' | 'yearly'
  hmMode: 'dow', // 'dow' | 'month'
  hmScale: 'rel', // 'rel' (min-max of this city, shows the daily pattern) | 'abs' (fixed WHO scale)
  row: null, // 0..6 weekday filter
  mon: null, // 0..11 calendar month filter
  season: null, // null | 'Winter' | 'Spring' | 'Summer' | 'Autumn'
  h: null, // 0..23 highlighted hour
  metric: 'mean', // 'mean' | 'above55' (shared F5 & F10)
  thr: new Set([15, 35, 55]), // active trend reference lines
  whoHighlight: false, // highlight >15 µg/m³ days in calendar
  cv: 'pm2_5', // correlation focus variable
  lv: 'daily_mean', // 'daily_mean' | 'hourly'
  cm: 'pearson', // 'pearson' | 'spearman'
  wx: 'boundary_layer_height', // active scatter weather var
  showMatrix: false, // progressive disclosure for 13x13 matrix
  calYr: 2025,
};

export let YR = {};
let defaultCalYr = 2025;

export function initYearRanges(meta) {
  const n = meta.length;
  const years = [...new Set(meta.map((m) => m.y))];
  YR = { all: [0, n - 1] };
  for (const y of years) {
    let first = -1;
    let last = -1;
    for (let i = 0; i < n; i++) {
      if (meta[i].y === y) {
        if (first === -1) first = i;
        last = i;
      }
    }
    YR[String(y)] = [first, last];
  }
  defaultCalYr = years.includes(2025) ? 2025 : years[years.length - 1];
  return years;
}

export function resetState(meta) {
  const years = [...new Set(meta.map((m) => m.y))];
  defaultCalYr = years.includes(2025) ? 2025 : years[years.length - 1];
  S.c = 'Hanoi';
  S.cmp = new Set(CONFIG.COMPARE);
  S.yr = 'all';
  S.r = [...YR.all];
  S.agg = 'monthly';
  S.hmMode = 'dow';
  S.hmScale = 'rel';
  S.row = null;
  S.mon = null;
  S.season = null;
  S.h = null;
  S.metric = 'mean';
  S.thr = new Set([15, 35, 55]);
  S.whoHighlight = false;
  S.cv = 'pm2_5';
  S.lv = 'daily_mean';
  S.cm = 'pearson';
  S.wx = 'boundary_layer_height';
  S.showMatrix = false;
  S.calYr = defaultCalYr;
}

export function syncUrlFromState() {
  const params = new URLSearchParams();
  const cityNames = new Set(CONFIG.CITIES.map((c) => c.name));
  if (S.tab !== 'overview') params.set('tab', S.tab);
  if (S.c !== 'Hanoi' && cityNames.has(S.c)) params.set('city', S.c);
  if (S.yr === 'custom') {
    params.set('yr', 'custom');
    params.set('r', `${S.r[0]},${S.r[1]}`);
  } else if (S.yr !== 'all') {
    params.set('yr', S.yr);
  }
  if (S.agg !== 'monthly') params.set('agg', S.agg);
  const cmpArr = [...S.cmp].sort();
  const defCmp = [...CONFIG.COMPARE].sort();
  if (cmpArr.join('|') !== defCmp.join('|')) params.set('cmp', cmpArr.join(','));
  if (S.hmMode !== 'dow') params.set('hm', S.hmMode);
  if (S.hmScale !== 'rel') params.set('hs', S.hmScale);
  if (S.row != null) params.set('row', String(S.row));
  if (S.mon != null) params.set('mon', String(S.mon));
  if (S.season) params.set('season', S.season);
  if (S.h != null) params.set('h', String(S.h));
  if (S.metric !== 'mean') params.set('metric', S.metric);
  const thrArr = [...S.thr].sort((a, b) => a - b);
  if (thrArr.join(',') !== '15,35,55') params.set('thr', thrArr.join(','));
  if (S.cv !== 'pm2_5') params.set('cv', S.cv);
  if (S.lv !== 'daily_mean') params.set('lv', S.lv);
  if (S.cm !== 'pearson') params.set('cm', S.cm);
  if (S.wx !== 'boundary_layer_height') params.set('wx', S.wx);
  if (S.showMatrix) params.set('matrix', '1');
  if (S.calYr != null && S.calYr !== defaultCalYr) params.set('cal', String(S.calYr));

  const qs = params.toString();
  const next = qs ? `${location.pathname}?${qs}${location.hash}` : `${location.pathname}${location.hash}`;
  history.replaceState(null, '', next);
}

export function hydrateStateFromUrl(meta) {
  const params = new URLSearchParams(location.search);
  const cityNames = new Set(CONFIG.CITIES.map((c) => c.name));
  const varKeys = new Set(CONFIG.ALL_VARS.map((v) => v[1]));
  const wxKeys = new Set(CONFIG.WEATHER_DAILY.map((w) => w[0]));
  const years = [...new Set(meta.map((m) => m.y))];
  const tabs = new Set(['overview', 'timing', 'trends', 'cities', 'weather', 'all']);
  const seasons = new Set(['Winter', 'Spring', 'Summer', 'Autumn']);

  const tab = params.get('tab');
  if (tab && tabs.has(tab)) S.tab = tab;

  const city = params.get('city');
  if (city && cityNames.has(city)) S.c = city;

  const yr = params.get('yr');
  if (yr === 'custom') {
    const r = (params.get('r') || '').split(',').map(Number);
    if (
      r.length === 2 &&
      Number.isInteger(r[0]) &&
      Number.isInteger(r[1]) &&
      r[0] >= 0 &&
      r[1] < meta.length &&
      r[0] <= r[1]
    ) {
      S.yr = 'custom';
      S.r = r;
    }
  } else if (yr && YR[yr]) {
    S.yr = yr;
    S.r = [...YR[yr]];
  }

  const agg = params.get('agg');
  if (agg === 'daily' || agg === 'monthly' || agg === 'yearly') S.agg = agg;

  if (params.has('cmp')) {
    const raw = params.get('cmp');
    S.cmp = new Set(raw ? raw.split(',').filter((n) => cityNames.has(n)) : []);
  }

  const hm = params.get('hm');
  if (hm === 'dow' || hm === 'month') S.hmMode = hm;

  const hs = params.get('hs');
  if (hs === 'abs' || hs === 'rel') S.hmScale = hs;

  const row = params.get('row');
  if (row !== null && Number.isInteger(+row) && +row >= 0 && +row <= 6) S.row = +row;

  const mon = params.get('mon');
  if (mon !== null && Number.isInteger(+mon) && +mon >= 0 && +mon <= 11) S.mon = +mon;

  const season = params.get('season');
  if (season && seasons.has(season)) S.season = season;

  const h = params.get('h');
  if (h !== null && Number.isInteger(+h) && +h >= 0 && +h <= 23) S.h = +h;

  const metric = params.get('metric');
  if (metric === 'mean' || metric === 'above55') S.metric = metric;

  if (params.has('thr')) {
    const raw = params.get('thr');
    S.thr = new Set(raw ? raw.split(',').map(Number).filter((v) => v === 15 || v === 35 || v === 55) : []);
  }

  const cv = params.get('cv');
  if (cv && varKeys.has(cv)) S.cv = cv;

  const lv = params.get('lv');
  if (lv === 'daily_mean' || lv === 'hourly') S.lv = lv;

  const cm = params.get('cm');
  if (cm === 'pearson' || cm === 'spearman') S.cm = cm;

  const wx = params.get('wx');
  if (wx && wxKeys.has(wx)) S.wx = wx;

  if (params.get('matrix') === '1') S.showMatrix = true;

  const cal = Number(params.get('cal'));
  if (years.includes(cal)) S.calYr = cal;
}
