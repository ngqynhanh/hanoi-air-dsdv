import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';

export const $ = (sel) => document.querySelector(sel);
export const f1 = (v) => v.toFixed(1);
export const fi = (v) => Math.round(v).toLocaleString('en-US');

export const DNAME = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DPL = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
export const MNAME = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const SEASONS = {
  Winter: { months: new Set([11, 0, 1]), label: 'Winter (Dec–Feb)', color: '#2b6cb0' },
  Spring: { months: new Set([2, 3, 4]), label: 'Spring (Mar–May)', color: '#2f855a' },
  Summer: { months: new Set([5, 6, 7]), label: 'Summer (Jun–Aug)', color: '#d69e2e' },
  Autumn: { months: new Set([8, 9, 10]), label: 'Autumn (Sep–Nov)', color: '#c05621' },
};

export function seasonOfMonth(m0) {
  if (m0 === 11 || m0 <= 1) return 'Winter';
  if (m0 <= 4) return 'Spring';
  if (m0 <= 7) return 'Summer';
  return 'Autumn';
}

// Overlay lines avoid red/orange (pollution colours) and the primary blue.
export const CMP_PAL = ['#0d8f83', '#b7508a', '#8a6f3b', '#7a5cc4', '#4f9d2f', '#2f8fc9', '#5d6b78', '#c7a000'];

const PM_STOPS = [
  [10, [79, 143, 122]],
  [25, [227, 184, 79]],
  [35, [224, 123, 57]],
  [55, [194, 59, 59]],
  [80, [110, 29, 69]],
];

const PCT_STOPS = [
  [0, [79, 143, 122]],
  [10, [227, 184, 79]],
  [25, [224, 123, 57]],
  [45, [194, 59, 59]],
  [70, [110, 29, 69]],
];

function interpColor(v, stops) {
  if (!Number.isFinite(v)) return 'var(--nodata)';
  if (v <= stops[0][0]) return `rgb(${stops[0][1].join(',')})`;
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a, c1] = stops[i - 1];
      const [b, c2] = stops[i];
      const t = (v - a) / (b - a);
      const rgb = c1.map((k, idx) => Math.round(k + (c2[idx] - k) * t));
      return `rgb(${rgb.join(',')})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(',')})`;
}

export const col = (v) => interpColor(v, PM_STOPS);
export const pctCol = (v) => interpColor(v, PCT_STOPS);

export function inkOnRgb(rgbStr) {
  const m = rgbStr.match(/\d+/g);
  if (!m) return '#161a1d';
  const [r, g, b] = m.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b > 148 ? '#161a1d' : '#ffffff';
}

export const hh = (h) => `${String(h).padStart(2, '0')}:00`;
export const shortCity = (n) => n.replace('Ho Chi Minh City', 'HCMC');
export const rangeLabel = () => `${DB.meta[S.r[0]].date} to ${DB.meta[S.r[1]].date}`;
export const fullRange = () => `${DB.meta[0].date} to ${DB.meta[DB.days - 1].date}`;
export const varLabel = (k) => (CONFIG.ALL_VARS.find((v) => v[1] === k) || [k])[0];

export function inc(d) {
  const m = DB.meta[d];
  if (S.row != null && m.w !== S.row) return false;
  if (S.mon != null && m.m !== S.mon) return false;
  if (S.season && !SEASONS[S.season].months.has(m.m)) return false;
  return true;
}

export function activeScopeLabel() {
  const parts = [];
  if (S.season) parts.push(S.season);
  if (S.row != null) parts.push(DPL[S.row]);
  if (S.mon != null) parts.push(MNAME[S.mon]);
  return parts.join(' · ');
}

export function avg(c) {
  let sum = 0;
  let obs = 0;
  let daysFiltered = 0;
  let validDays = 0;
  let aboveWho = 0;
  let above55 = 0;

  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    daysFiltered++;
    const x = DB.P[c][d];
    if (x === x) {
      validDays++;
      const n = DB.O[c][d] || 24;
      sum += x * n;
      obs += n;
      if (x > CONFIG.WHO) aboveWho++;
      if (x > CONFIG.HIGH_THRESHOLD) above55++;
    }
  }
  return {
    m: obs ? sum / obs : NaN,
    o: obs,
    t: daysFiltered,
    validDays,
    aboveWhoPct: validDays ? (100 * aboveWho) / validDays : NaN,
    above55Pct: validDays ? (100 * above55) / validDays : NaN,
  };
}
