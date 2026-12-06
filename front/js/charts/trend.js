import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { DUR, EASE, cancelTween, lerp, reduced, tween } from '../motion.js';
import { clearLinkedHighlights, highlightCalendarKey } from './linking.js';
import { $, CMP_PAL, MNAME, activeScopeLabel, f1, fi, inc, shortCity } from './shared.js';

/* ============================================================================
   F4: Multi-city trend chart (clickable periods + hover city linking)
   ============================================================================ */
function groups() {
  const g = new Map();
  for (let d = S.r[0]; d <= S.r[1]; d++) {
    if (!inc(d)) continue;
    const m = DB.meta[d];
    const k = S.agg === 'daily' ? m.date : S.agg === 'monthly' ? m.date.slice(0, 7) : String(m.y);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(d);
  }
  return [...g];
}

function partialNote(ds) {
  if (S.row != null || S.mon != null || S.season || S.agg === 'daily') return '';
  const m = DB.meta[ds[0]];
  const exp =
    S.agg === 'monthly'
      ? new Date(Date.UTC(m.y, m.m + 1, 0)).getUTCDate()
      : m.y % 4 === 0 && (m.y % 100 !== 0 || m.y % 400 === 0)
        ? 366
        : 365;
  return ds.length < exp ? ` (partial: ${ds.length}/${exp}d)` : '';
}

export const trendNames = () => [S.c, ...[...S.cmp].filter((x) => x !== S.c)];
export const lineColor = (j) => (j === 0 ? 'var(--accent)' : CMP_PAL[(j - 1) % CMP_PAL.length]);

const TW = 560;
const TH = 248;
const TL = 44;
const TRM = 84;
const TB = 24;

let trShown = null; // what is currently on screen: { n, names, ser, mx }
let trCur = null; // final model (used by hover handlers)
let trHover = -1;
let trSig = '';

function trendModel() {
  const G = groups();
  const names = trendNames();
  if (!G.length) return { ok: false, msg: 'No observations match the current filter.' };
  const ser = names.map((c) =>
    G.map(([, ds]) => {
      let s = 0;
      let o = 0;
      for (const d of ds) {
        const x = DB.P[c][d];
        if (x === x) {
          const n = DB.O[c][d] || 24;
          s += x * n;
          o += n;
        }
      }
      return { v: o ? s / o : NaN, o };
    })
  );
  const vals = ser.flat().map((p) => p.v).filter(Number.isFinite);
  if (!vals.length) return { ok: false, msg: 'Not enough data in this date range.' };
  return { ok: true, G, names, ser, mx: Math.max(60, ...vals) * 1.1 };
}

function polyLen(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return len;
}

/**
 * Build the SVG body for one frame. `ser`/`mx` may be interpolated values;
 * `grow[j]` (0..1) draws line j in with a dash offset (overlay switched on).
 */
function trendMarkup(m, ser, mx, grow, opts = {}) {
  const { G, names } = m;
  const X = (i) => TL + (G.length > 1 ? (i * (TW - TL - TRM)) / (G.length - 1) : (TW - TL - TRM) / 2);
  const Y = (v) => TH - TB - (v / mx) * (TH - TB - 14);

  let st = '';
  const i2025Start = G.findIndex(([k]) => k.startsWith('2025'));
  let i2025End = -1;
  for (let i = G.length - 1; i >= 0; i--) {
    if (G[i][0].startsWith('2025')) {
      i2025End = i;
      break;
    }
  }
  if (i2025Start !== -1 && i2025End >= i2025Start) {
    const bx = X(i2025Start) - (G.length > 1 ? 3 : 18);
    const bw = Math.max(24, X(i2025End) - X(i2025Start) + (G.length > 1 ? 6 : 36));
    const bandTxt = bw < 115 ? '2025*' : '2025: check for model shift';
    st += `<rect x="${bx}" y="12" width="${bw}" height="${TH - TB - 12}" fill="var(--surface-alt)" opacity="0.78"/>`;
    st += `<text x="${bx + bw / 2}" y="${TH - TB - 5}" text-anchor="middle" style="font-size:9px;fill:var(--muted)">${bandTxt}</text>`;
  }

  [15, 35, 55].forEach((t) => {
    if (!S.thr.has(t)) return;
    const y = Y(t);
    const lbl = t === 15 ? '15 WHO' : String(t);
    st += `<line x1="${TL}" x2="${TW - TRM}" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-dasharray="4 3" opacity="0.55"/>`;
    st += `<text x="${TL - 5}" y="${y + 3.5}" text-anchor="end" style="font-size:9.5px">${lbl}</text>`;
  });

  const tickIdx = G.length === 1 ? [0] : [0, Math.floor((G.length - 1) / 2), G.length - 1];
  tickIdx.forEach((i, j) => {
    const anchor = G.length === 1 ? 'middle' : j === 0 ? 'start' : j === 2 ? 'end' : 'middle';
    st += `<text x="${X(i)}" y="${TH - 6}" text-anchor="${anchor}" style="font-size:10px">${G[i][0]}</text>`;
  });

  let dt = '';
  (opts.ghost || []).forEach((g) => {
    const gp = g.vals.map((v, i) => (Number.isFinite(v) ? [X(i), Y(v)] : null)).filter(Boolean);
    if (gp.length > 1) {
      dt += `<polyline fill="none" stroke="${g.color}" stroke-width="1.55" stroke-linejoin="round" opacity="${(0.82 * g.alpha).toFixed(2)}" pointer-events="none" points="${gp.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>`;
    }
  });
  const labs = [];
  names.forEach((c, j) => {
    const color = lineColor(j);
    const pts = ser[j].map((p, i) => (Number.isFinite(p.v) ? [X(i), Y(p.v)] : null)).filter(Boolean);
    if (pts.length > 1) {
      let dash = '';
      if (grow && grow[j] != null && grow[j] < 1) {
        const len = polyLen(pts);
        dash = ` stroke-dasharray="${len.toFixed(1)} ${len.toFixed(1)}" stroke-dashoffset="${(len * (1 - grow[j])).toFixed(1)}"`;
      }
      dt += `<polyline class="trend-line" data-trend-city="${c}" fill="none" stroke="${color}" stroke-width="${j === 0 ? 2.8 : 1.55}" stroke-linejoin="round" opacity="${j === 0 ? 1 : 0.82}"${dash} points="${pts.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>`;
    } else if (pts.length === 1) {
      dt += `<circle class="trend-line" data-trend-city="${c}" cx="${pts[0][0]}" cy="${pts[0][1]}" r="4" fill="${color}"/>`;
    }
    if (pts.length) {
      labs.push({ c, x: pts[pts.length - 1][0] + 6, y: pts[pts.length - 1][1] + 3.5, t: shortCity(c), color, b: j === 0 });
    }
  });
  labs.sort((a, b) => a.y - b.y);
  // Push labels apart downwards, then back up where the bottom edge squeezed them.
  labs.forEach((l, i) => {
    if (i > 0 && l.y < labs[i - 1].y + 13) l.y = labs[i - 1].y + 13;
    l.y = Math.min(TH - TB - 2, Math.max(14, l.y));
  });
  for (let k = labs.length - 2; k >= 0; k--) if (labs[k].y > labs[k + 1].y - 13) labs[k].y = labs[k + 1].y - 13;
  labs.forEach((l) => {
    dt += `<text class="trend-label" data-c="${l.c}" data-city-hover="${l.c}" x="${l.x}" y="${l.y}" style="cursor:pointer;fill:${l.color};font-weight:${l.b ? 700 : 500};font-size:10.5px">${l.t}</text>`;
  });

  let annot = '';
  if (opts.annot) {
    annot = `<g class="tr-annot" style="--annot-delay:${opts.annotDelay || 0}ms">`;
    // Dry-season band (Dec-Apr) for daily/monthly views
    if (S.agg !== 'yearly') {
      let runStart = -1;
      let first = true;
      const inDry = (k) => {
        const mo = Number(k.slice(5, 7));
        return mo === 12 || mo <= 4;
      };
      for (let i = 0; i <= G.length; i++) {
        const dry = i < G.length && inDry(G[i][0]);
        if (dry && runStart < 0) runStart = i;
        if (!dry && runStart >= 0) {
          const half = G.length > 1 ? (TW - TL - TRM) / (G.length - 1) / 2 : 0;
          const x0 = Math.max(TL, X(runStart) - half);
          const x1 = Math.min(TW - TRM, X(i - 1) + half);
          annot += `<rect x="${x0}" y="12" width="${Math.max(1, x1 - x0)}" height="${TH - TB - 12}" fill="var(--ink)" opacity="0.055"/>`;
          if (first && x1 - x0 > 46) {
            annot += `<text x="${x0 + 4}" y="${TH - TB - 17}" style="font-size:9px;fill:var(--ink-2)">dry season</text>`;
            first = false;
          }
          runStart = -1;
        }
      }
    }
    // Peak of the selected city
    let pk = -1;
    ser[0].forEach((p, i) => {
      if (Number.isFinite(p.v) && (pk < 0 || p.v > ser[0][pk].v)) pk = i;
    });
    if (pk >= 0) {
      const px0 = X(pk);
      const py0 = Y(ser[0][pk].v);
      const right = px0 > TL + (TW - TL - TRM) * 0.55;
      annot +=
        `<circle cx="${px0}" cy="${py0}" r="4" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/>` +
        `<text x="${px0 + (right ? -7 : 7)}" y="${Math.max(11, py0 - 7)}" text-anchor="${right ? 'end' : 'start'}" style="font-size:10px;font-weight:600;fill:var(--ink);paint-order:stroke;stroke:var(--surface);stroke-width:3px">Peak ${G[pk][0]}: ${f1(ser[0][pk].v)}</text>`;
    }
    annot += `</g>`;
  }

  const ov =
    `<line id="vl" y1="12" y2="${TH - TB}" stroke="var(--ink)" stroke-dasharray="2 2" opacity="0"/>` +
    `<rect id="ov" x="${TL}" y="0" width="${TW - TL - TRM}" height="${TH - TB}" fill="transparent" style="cursor:${S.agg !== 'daily' ? 'pointer' : 'crosshair'}" data-tip=""/>`;

  return `<g class="tr-static">${st}</g><g class="tr-data">${dt}</g>${annot}${ov}`;
}

function bindTrendHandlers(svg) {
  if (svg.dataset.bound === '1') return;
  svg.dataset.bound = '1';
  svg.onpointermove = (e) => {
    const vl = svg.querySelector('#vl');
    const ov = svg.querySelector('#ov');
    if (!trCur || !vl || !ov) return;
    if (e.target.closest('.trend-label')) {
      vl.setAttribute('opacity', '0');
      return;
    }
    const { G, names, ser } = trCur;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * TW;
    const i = G.length > 1 ? Math.round(((x - TL) / (TW - TL - TRM)) * (G.length - 1)) : 0;
    if (i < 0 || i >= G.length) return;
    trHover = i;
    const px0 = TL + (G.length > 1 ? (i * (TW - TL - TRM)) / (G.length - 1) : (TW - TL - TRM) / 2);
    vl.setAttribute('x1', px0);
    vl.setAttribute('x2', px0);
    vl.setAttribute('opacity', '0.55');
    const scope = activeScopeLabel();
    const clickHint = S.agg !== 'daily' ? `\nClick to zoom into ${G[i][0]}` : '';
    ov.dataset.tip =
      `${G[i][0]}${partialNote(G[i][1])}${scope ? ' · ' + scope : ''}\n` +
      names
        .map((c, j) => `${c}: ${Number.isFinite(ser[j][i].v) ? f1(ser[j][i].v) + ' µg/m³' : 'no data'} (${fi(ser[j][i].o)} obs)`)
        .join('\n') +
      clickHint +
      `\n${CONFIG.PROVENANCE}`;
    highlightCalendarKey(G[i][0]);
  };
  svg.onpointerleave = () => {
    trHover = -1;
    const vl = svg.querySelector('#vl');
    if (vl) vl.setAttribute('opacity', '0');
    clearLinkedHighlights();
  };
  svg.addEventListener('click', (e) => {
    if (!e.target.closest('#ov') || !trCur) return;
    const { G } = trCur;
    if (trHover >= 0 && trHover < G.length && S.agg !== 'daily') {
      const ds = G[trHover][1];
      if (ds.length) {
        svg.dispatchEvent(
          new CustomEvent('airlens:zoom-range', {
            bubbles: true,
            detail: { start: ds[0], end: ds[ds.length - 1], key: G[trHover][0] },
          })
        );
      }
    }
  });
}

export function trend() {
  const svg = $('#tr');
  const m = trendModel();
  bindTrendHandlers(svg);

  if (!m.ok) {
    cancelTween('trend');
    trShown = null;
    trCur = null;
    trSig = '';
    svg.setAttribute('viewBox', `0 0 ${TW} ${TH}`);
    svg.innerHTML = `<text x="${TW / 2}" y="${TH / 2}" text-anchor="middle" style="font-size:13px;fill:var(--muted)">${m.msg}</text>`;
    return;
  }

  trCur = m;
  const sig =
    m.names.join('|') +
    '#' + S.agg + [...S.thr].join(',') + '#' +
    m.G.map((g) => g[0]).join(',') + '#' +
    m.ser.map((s) => s.map((p) => (Number.isFinite(p.v) ? p.v.toFixed(2) : 'x')).join(',')).join(';');
  if (sig === trSig && svg.querySelector('.tr-data')) {
    trendText(m);
    return;
  }
  trSig = sig;
  svg.setAttribute('viewBox', `0 0 ${TW} ${TH}`);
  const old = trShown;
  const oldData = svg.querySelector('.tr-data');

  // Same number of points: the lines slide. Otherwise: crossfade.
  // Different lengths (12 months -> 11) are resampled onto the new x positions, so every
  // period change slides instead of crossfading.
  const sameCount = !!old && old.n >= 2 && m.G.length >= 2 && !reduced();
  const resample = (vals, n) => {
    if (vals.length === n) return vals;
    return Array.from({ length: n }, (_, i) => {
      const u = (i / (n - 1)) * (vals.length - 1);
      const a = vals[Math.floor(u)];
      const b = vals[Math.ceil(u)];
      return Number.isFinite(a) && Number.isFinite(b) ? lerp(a, b, u - Math.floor(u)) : Number.isFinite(a) ? a : b;
    });
  };
  const overlays = m.names.slice(1);
  const oldOverlays = old ? old.names.slice(1) : [];
  // Slot mapping: primary slot always follows the primary city (slides Hanoi -> Da Nang);
  // overlays are matched by name.
  const src = (j) => {
    if (!old) return -1;
    if (j === 0) return 0;
    const k = old.names.indexOf(m.names[j]);
    return k > 0 ? k : -1;
  };
  const added = m.names.map((_, j) => src(j) < 0 && j > 0 && !!old);
  const removedAny = !!old && oldOverlays.some((n) => !overlays.includes(n));

  const ghosts = removedAny
    ? oldOverlays
        .filter((n) => !overlays.includes(n))
        .map((n) => {
          const k = old.names.indexOf(n);
          return { vals: resample(old.ser[k].map((p) => p.v), m.G.length), color: lineColor(k) };
        })
    : [];

  const frame = (t, final) => {
    const ser = m.ser.map((s, j) => {
      const k = src(j);
      if (k < 0 || !old) return s;
      const prev = resample(old.ser[k].map((q) => q.v), s.length);
      return s.map((p, i) => {
        const a = prev[i];
        return { v: Number.isFinite(a) && Number.isFinite(p.v) ? lerp(a, p.v, t) : p.v, o: p.o };
      });
    });
    const mx = old ? lerp(old.mx, m.mx, t) : m.mx;
    const grow = added.map((a) => (a ? t : null));
    const ghost = sameCount && !final ? ghosts.map((g) => ({ ...g, alpha: 1 - t })) : [];
    svg.innerHTML = trendMarkup(m, ser, mx, grow, {
      ghost,
      ...(final ? { annot: true, annotDelay: sameCount ? 0 : 140 } : {}),
    });
    trShown = { n: m.G.length, names: m.names, ser, mx };
  };

  cancelTween('trend');
  if (sameCount) {
    tween('trend', DUR.slow, (t) => frame(t, t >= 1));
  } else {
    frame(1, true);
    if (old && oldData && !reduced()) {
      fadeGhost(svg, oldData);
      const nd = svg.querySelector('.tr-data');
      if (nd && nd.animate) nd.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE });
    }
  }

  trendText(m);
}

function trendText(m) {
  // Descriptive title from the data (9.5)
  const ser0 = m.ser[0];
  let pk = -1;
  ser0.forEach((p, i) => {
    if (Number.isFinite(p.v) && (pk < 0 || p.v > ser0[pk].v)) pk = i;
  });
  let title = `PM2.5 in ${S.c}`;
  if (pk >= 0) {
    const key = m.G[pk][0];
    if (S.agg === 'yearly') {
      title = `${S.c}: PM2.5 is highest in ${key}`;
    } else {
      const mo = Number(key.slice(5, 7)) - 1;
      const dry = mo === 11 || mo <= 3;
      title = `${S.c}: PM2.5 peaks in ${MNAME[mo]} ${key.slice(0, 4)}${dry ? ', in the dry season (Dec–Apr)' : ''}`;
    }
  }
  $('#trTitle').textContent = title;
  $('#trSub').textContent = `Multi-city PM2.5 trend (µg/m³, ${S.agg} average)`;
}

function fadeGhost(svg, oldData) {
  if (reduced() || !oldData.animate) return;
  const ghost = oldData.cloneNode(true);
  ghost.classList.add('tr-ghost');
  ghost.setAttribute('pointer-events', 'none');
  const nd = svg.querySelector('.tr-data');
  if (!nd) return;
  svg.insertBefore(ghost, nd);
  const a = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUR.base, easing: EASE, fill: 'forwards' });
  a.onfinish = () => ghost.remove();
  a.oncancel = () => ghost.remove();
}
