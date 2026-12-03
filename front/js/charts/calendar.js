import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { $, DNAME, MNAME, col, f1, inc } from './shared.js';

/* ============================================================================
   F11: Calendar heatmap (linked with Heatmap, Trend, Scatter, WHO Card)
   ============================================================================ */
let calKey = null;
let calRefs = null;

function buildCalendar(svg, yr) {
  const jan1 = new Date(Date.UTC(yr, 0, 1));
  const jan1Dow = (jan1.getUTCDay() + 6) % 7;
  const dec31 = new Date(Date.UTC(yr, 11, 31));
  const totalDaysInYear = Math.round((dec31 - jan1) / 86400000) + 1;
  const totalWeeks = Math.ceil((jan1Dow + totalDaysInYear) / 7);
  const cell = 13;
  const step = 15;
  const L = 30;
  const T = 22;

  let s =
    `<defs><pattern id="cal-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<line x1="0" y1="0" x2="0" y2="5" stroke="var(--ink)" stroke-opacity="0.35" stroke-width="1.3"/></pattern></defs>`;

  ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].forEach((lbl, idx) => {
    if (lbl) s += `<text class="cal-dl" data-dow="${idx}" x="${L - 6}" y="${T + idx * step + cell - 2}" text-anchor="end" style="font-size:9.5px">${lbl}</text>`;
  });

  const monthCols = new Array(12).fill(null);
  for (let o = 0; o < totalDaysInYear; o++) {
    const dt = new Date(Date.UTC(yr, 0, 1 + o));
    const mo = dt.getUTCMonth();
    if (monthCols[mo] === null) monthCols[mo] = Math.floor((jan1Dow + o) / 7);
  }
  monthCols.forEach((wk, mo) => {
    if (wk === null) return;
    s += `<text class="cal-ml" data-mo="${mo}" x="${L + wk * step}" y="14" data-cal-month="${mo}" style="cursor:pointer;font-size:10px;font-weight:600;fill:var(--ink-2)">${MNAME[mo]}</text>`;
  });

  const list = [];
  for (let o = 0; o < totalDaysInYear; o++) {
    const dt = new Date(Date.UTC(yr, 0, 1 + o));
    const dateStr = dt.toISOString().slice(0, 10);
    const mo = dt.getUTCMonth();
    const dow = (dt.getUTCDay() + 6) % 7;
    const x = L + Math.floor((jan1Dow + o) / 7) * step;
    const y = T + dow * step;
    const idx = DB.dateIndex.get(dateStr);
    if (idx === undefined) {
      s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="var(--surface-alt)" stroke="var(--rule)" stroke-width="0.5" data-tip="${dateStr}\nOutside dataset"/>`;
      continue;
    }
    list.push({ idx, dateStr, mo, dow });
    s += `<rect class="cal-day" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" data-cal-month="${mo}" data-cal-date="${dateStr}" data-cal-ym="${dateStr.slice(0, 7)}" data-cal-dow="${dow}" data-cal-mo="${mo}"/>`;
    s += `<rect class="cal-hatch" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="url(#cal-hatch)" pointer-events="none" style="display:none"/>`;
  }

  s += `<rect id="cal-ring" x="-2" y="-2" width="${cell + 4}" height="${cell + 4}" rx="3" fill="none" stroke="var(--ink)" stroke-width="2" pointer-events="none" opacity="0"/>`;
  svg.setAttribute('viewBox', `0 0 ${L + totalWeeks * step + 8} ${T + 7 * step + 6}`);
  svg.innerHTML = s;
  const rects = svg.querySelectorAll('.cal-day');
  const hatches = svg.querySelectorAll('.cal-hatch');
  list.forEach((d, i) => {
    d.rect = rects[i];
    d.hatch = hatches[i];
  });
  calRefs = list;
}

export function calendar() {
  const svg = $('#cal');
  if (!svg || !DB.days) return;

  const years = [...new Set(DB.meta.map((m) => m.y))];
  if (!years.includes(S.calYr)) S.calYr = years.includes(2025) ? 2025 : years[years.length - 1];
  const calSel = $('#calyr');
  if (calSel && !calSel.options.length) {
    calSel.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join('');
  }
  if (calSel) calSel.value = String(S.calYr);

  const yr = S.calYr;
  // Cells are built once per year; later draws recolour them in place so fills transition.
  if (calKey !== yr || !calRefs || !svg.querySelector('.cal-day')) {
    buildCalendar(svg, yr);
    calKey = yr;
  }

  let validDays = 0;
  calRefs.forEach(({ idx, dateStr, mo, dow, rect, hatch }) => {
    const v = DB.P[S.c][idx];
    const vmax = DB.PMax[S.c][idx];
    const obs = DB.O[S.c][idx];
    if (!Number.isFinite(v)) {
      rect.classList.add('nodata');
      rect.style.fill = 'var(--nodata)';
      rect.style.opacity = '1';
      rect.setAttribute('data-tip', `${dateStr}\nNo observations`);
      hatch.style.display = 'none';
      return;
    }
    validDays++;
    const inSel = idx >= S.r[0] && idx <= S.r[1] && inc(idx);
    const whoMatch = !S.whoHighlight || v > CONFIG.WHO;
    const lowCov = obs < 19;
    rect.classList.remove('nodata');
    rect.style.fill = col(v);
    rect.style.opacity = inSel && whoMatch ? '1' : '0.16';
    rect.setAttribute(
      'data-tip',
      `${dateStr} (${DNAME[dow]})\nDaily mean: ${f1(v)} µg/m³` +
        (Number.isFinite(vmax) ? ` · Peak hour: ${f1(vmax)} µg/m³` : '') +
        `\n${obs}/24 hourly obs${lowCov ? ' *Low coverage' : ''}\nClick to zoom to ${MNAME[mo]} ${yr}\n${CONFIG.PROVENANCE}`
    );
    hatch.style.display = lowCov ? '' : 'none';
  });
  $('#calcap').textContent = `Daily PM2.5 in ${S.c} (${yr}, ${validDays} days). Click a month or day to zoom; active weekday/season filters dim non-matching days.`;
}


/* Hover marker for the daily calendar: a ring on the day, its weekday and month labels emphasised, the rest softened. */
export function highlightCalDay(rect) {
  const svg = $('#cal');
  if (!svg) return;
  const ring = svg.querySelector('#cal-ring');
  svg.querySelectorAll('.cal-dl.hot, .cal-ml.hot').forEach((t) => t.classList.remove('hot'));
  svg.querySelectorAll('.cal-day.hot').forEach((c) => c.classList.remove('hot'));
  if (!rect || !ring) {
    svg.classList.remove('hov');
    if (ring) ring.setAttribute('opacity', '0');
    return;
  }
  svg.classList.add('hov');
  rect.classList.add('hot');
  ring.style.transform = `translate(${rect.getAttribute('x')}px, ${rect.getAttribute('y')}px)`;
  ring.setAttribute('opacity', '1');
  const dl = svg.querySelector(`.cal-dl[data-dow="${rect.dataset.calDow}"]`);
  const ml = svg.querySelector(`.cal-ml[data-mo="${rect.dataset.calMo}"]`);
  if (dl) dl.classList.add('hot');
  if (ml) ml.classList.add('hot');
}
