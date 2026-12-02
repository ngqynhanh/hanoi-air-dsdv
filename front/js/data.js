import { CONFIG } from './config.js';

/**
 * Shared in-memory store:
 *  DB.meta[d]            { date, y, m, day, w } (m: 0..11, w: 0 = Monday..6 = Sunday)
 *  DB.dateIndex          Map<dateStr, dayIndex>
 *  DB.P[city][d]         daily mean PM2.5 (Float32Array, NaN = missing)
 *  DB.PMax[city][d]      daily max PM2.5  (Float32Array, NaN = missing)
 *  DB.O[city][d]         hourly obs count (Uint8Array)
 *  DB.W[city][varName]   daily weather array (Float32Array)
 *  DB.HD[city]           [{ y, w, h, m, n }]
 *  DB.HM[city]           [{ y, mo, h, m, n }] (mo: 0..11)
 *  DB.CR                 Map<'city|level|method|varA|varB', [r, n]>
 */
export const DB = {
  geo: null,
  days: 0,
  meta: [],
  dateIndex: new Map(),
  P: {},
  PMax: {},
  O: {},
  W: {},
  HD: {},
  HDyears: false,
  HM: {},
  HMyears: false,
  CR: new Map(),
  hasMethods: false,
};

/**
 * RFC-4180 compliant CSV parser (supports quoted fields containing commas/quotes).
 */
export function parseCSV(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  if (!rows.length) return [];

  const header = rows.shift();
  return rows.map((cols) => {
    const obj = {};
    for (let j = 0; j < header.length; j++) {
      obj[header[j]] = cols[j] ?? '';
    }
    return obj;
  });
}

export function cityOf(name) {
  const key = (name || '').trim().toLowerCase();
  const hit = CONFIG.CITIES.find((c) => c.name.toLowerCase() === key);
  return hit ? hit.name : undefined;
}

export function buildDaily(rows) {
  const k = CONFIG.COLS.daily;
  if (!rows.length || !(k.mean in rows[0]) || !(k.date in rows[0])) {
    throw new Error(`daily file needs columns: ${Object.values(k).join(', ')}`);
  }

  const dates = [...new Set(rows.map((r) => r[k.date]))].sort();
  const n = dates.length;
  const ix = new Map(dates.map((d, i) => [d, i]));

  DB.days = n;
  DB.dateIndex = ix;
  DB.meta = dates.map((s) => {
    const [y, m, d] = s.split('-').map(Number);
    const w = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
    return { date: s, y, m: m - 1, day: d, w };
  });

  DB.P = {};
  DB.PMax = {};
  DB.O = {};
  DB.W = {};
  for (const c of CONFIG.CITIES) {
    DB.P[c.name] = new Float32Array(n).fill(NaN);
    DB.PMax[c.name] = new Float32Array(n).fill(NaN);
    DB.O[c.name] = new Uint8Array(n);
    DB.W[c.name] = {};
    for (const [wk] of CONFIG.WEATHER_DAILY) {
      DB.W[c.name][wk] = new Float32Array(n).fill(NaN);
    }
  }

  for (const r of rows) {
    const c = cityOf(r[k.city]);
    if (!c) continue;
    const i = ix.get(r[k.date]);
    if (i === undefined) continue;

    const meanVal = parseFloat(r[k.mean]);
    if (Number.isFinite(meanVal)) {
      DB.P[c][i] = meanVal;
      DB.O[c][i] = Number(r[k.n]) || 0;
    }
    const maxVal = parseFloat(r[k.max]);
    if (Number.isFinite(maxVal)) {
      DB.PMax[c][i] = maxVal;
    }
    for (const [wk] of CONFIG.WEATHER_DAILY) {
      if (wk in r) {
        const wv = parseFloat(r[wk]);
        if (Number.isFinite(wv)) DB.W[c][wk][i] = wv;
      }
    }
  }
}

export function buildHD(rows) {
  const k = CONFIG.COLS.hourDow;
  DB.HD = {};
  DB.HDyears = rows.length > 0 && k.year in rows[0];
  for (const c of CONFIG.CITIES) DB.HD[c.name] = [];

  for (const r of rows) {
    const c = cityOf(r[k.city]);
    const m = parseFloat(r[k.mean]);
    if (!c || !Number.isFinite(m)) continue;
    DB.HD[c].push({
      y: DB.HDyears ? String(r[k.year]) : 'all',
      w: Number(r[k.dow]),
      h: Number(r[k.hour]),
      m,
      n: Number(r[k.n]) || 0,
    });
  }
}

export function buildHM(rows) {
  const k = CONFIG.COLS.hourMonth;
  DB.HM = {};
  DB.HMyears = rows.length > 0 && k.year in rows[0];
  for (const c of CONFIG.CITIES) DB.HM[c.name] = [];

  for (const r of rows) {
    const c = cityOf(r[k.city]);
    const m = parseFloat(r[k.mean]);
    if (!c || !Number.isFinite(m)) continue;
    DB.HM[c].push({
      y: DB.HMyears ? String(r[k.year]) : 'all',
      mo: Number(r[k.month]) - 1, // 0..11
      h: Number(r[k.hour]),
      m,
      n: Number(r[k.n]) || 0,
    });
  }
}

export function buildCorr(rows) {
  const k = CONFIG.COLS.corr;
  DB.CR = new Map();
  DB.hasMethods = rows.length > 0 && k.method in rows[0];

  for (const r of rows) {
    const c = r[k.city];
    const lv = r[k.level];
    const method = DB.hasMethods ? r[k.method] : 'pearson';
    const val = [parseFloat(r[k.r]), Number(r[k.n])];
    DB.CR.set(`${c}|${lv}|${method}|${r[k.x]}|${r[k.y]}`, val);
    DB.CR.set(`${c}|${lv}|${method}|${r[k.y]}|${r[k.x]}`, val);
  }
}

export function ingest(texts) {
  buildDaily(parseCSV(texts.daily));
  buildHD(parseCSV(texts.hourDow));
  if (texts.hourMonth) {
    buildHM(parseCSV(texts.hourMonth));
  } else {
    DB.HM = {};
    DB.HMyears = false;
    for (const c of CONFIG.CITIES) DB.HM[c.name] = [];
  }
  buildCorr(parseCSV(texts.corr));
}

export async function loadData() {
  const keys = Object.keys(CONFIG.FILES);
  const csvPromises = keys.map(async (k) => {
    const url = CONFIG.DATA_DIR + CONFIG.FILES[k];
    const resp = await fetch(url);
    if (!resp.ok) {
      // Allow hourMonth to be optional only if user supplies legacy 3-file sets
      if (k === 'hourMonth' && resp.status === 404) return [k, null];
      throw new Error(`Cannot load ${url} (HTTP ${resp.status})`);
    }
    return [k, await resp.text()];
  });

  const geoPromise = fetch(CONFIG.GEO_URL)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

  const [csvEntries, geo] = await Promise.all([Promise.all(csvPromises), geoPromise]);
  const texts = Object.fromEntries(csvEntries);
  DB.geo = geo;
  ingest(texts);
  return true;
}
