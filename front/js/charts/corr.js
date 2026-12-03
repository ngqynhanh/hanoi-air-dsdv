import { CONFIG } from '../config.js';
import { DB } from '../data.js';
import { S } from '../state.js';
import { flip } from '../motion.js';
import { $, fi, fullRange, varLabel } from './shared.js';

/* ============================================================================
   Correlations + On-Demand Weather Scatter (with clickable Season cross-filter)
   ============================================================================ */
const crv = (a, b) => {
  if (a === b) return [1, null];
  return DB.CR.get(`${S.c}|${S.lv}|${S.cm}|${a}|${b}`) || [NaN, 0];
};

const cc = (r) => {
  if (!Number.isFinite(r)) return 'none';
  return r >= 0
    ? `rgba(194,59,59,${Math.min(1, Math.abs(r) * 0.92 + 0.08).toFixed(2)})`
    : `rgba(43,108,176,${Math.min(1, Math.abs(r) * 0.92 + 0.08).toFixed(2)})`;
};

const lvName = () => (S.lv === 'daily_mean' ? 'daily averages' : 'hourly values');
export const cmName = () => (S.cm === 'spearman' ? 'Spearman ρ' : 'Pearson r');

function ensureRk() {
  const box = $('#rk');
  if (box.dataset.ready === '1') return false;
  box.innerHTML =
    `<div id="rkRows">` +
    CONFIG.ALL_VARS.map(
      (v) =>
        `<div class="bar" data-v="${v[1]}"><span>${v[0]}${v[2] === 'weather' ? ' <small>wx</small>' : ''}</span><span class="track"><i></i></span><span class="num"></span></div>`
    ).join('') +
    `</div><p class="cap" id="rkCap" style="margin-top:8px"></p>`;
  box.dataset.ready = '1';
  return true;
}

let matN = 0;
let matRefs = null;

function buildMatrix(G) {
  const n = G.length;
  const cw = 33;
  const L = 76;
  const T = 6;
  let s = '';
  G.forEach((a, i) => {
    s += `<text class="mx-row" x="${L - 6}" y="${T + i * cw + cw / 2 + 3.5}" text-anchor="end" style="font-size:10px">${a[0]}</text>`;
    s += `<text class="mx-col" transform="translate(${L + i * cw + cw / 2 - 2},${T + n * cw + 12}) rotate(45)" style="font-size:10px">${a[0]}</text>`;
    G.forEach((b, j) => {
      const pos = `x="${L + j * cw}" y="${T + i * cw}" width="${cw - 1.5}" height="${cw - 1.5}" rx="1.5"`;
      s += `<rect ${pos} fill="var(--surface-alt)"/>`;
      s += `<rect class="mx-cell" ${pos} style="cursor:pointer" data-v="${a[1]}" data-vj="${b[1]}"/>`;
      s += `<text class="mx-txt" x="${L + j * cw + cw / 2 - 0.5}" y="${T + i * cw + cw / 2 + 3}" text-anchor="middle" style="font-size:8.5px;pointer-events:none"></text>`;
    });
  });
  const svg = $('#ch');
  svg.setAttribute('viewBox', `0 0 ${L + n * cw + 6} ${T + n * cw + 64}`);
  svg.innerHTML = s;
  matRefs = {
    rows: [...svg.querySelectorAll('.mx-row')],
    cols: [...svg.querySelectorAll('.mx-col')],
    cells: [...svg.querySelectorAll('.mx-cell')],
    txt: [...svg.querySelectorAll('.mx-txt')],
  };
  matN = n;
}

export function corr() {
  const rk = CONFIG.ALL_VARS.filter((v) => v[1] !== S.cv)
    .map((v) => [v, ...crv(S.cv, v[1])])
    .filter((x) => Number.isFinite(x[1]))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 10);

  $('#cv').value = S.cv;
  $('#lv').value = S.lv;
  if ($('#cm')) {
    $('#cm').value = S.cm;
    $('#cm').disabled = !DB.hasMethods;
  }

  // Ranked list: 20 persistent rows, the top 10 shown. Bars grow, rows slide to their new rank.
  const firstRk = ensureRk();
  const box = $('#rkRows');
  const rows = new Map([...box.children].map((el) => [el.dataset.v, el]));
  const order = rk.map(([v]) => v[1]);
  const rest = CONFIG.ALL_VARS.map((v) => v[1]).filter((k) => !order.includes(k));
  (firstRk ? (_e, fn) => fn() : flip)([...rows.values()], () => {
    order.concat(rest).forEach((k) => box.appendChild(rows.get(k)));
    rest.forEach((k) => {
      rows.get(k).style.display = 'none';
    });
    order.forEach((k) => {
      rows.get(k).style.display = '';
    });
  });
  rk.forEach(([v, r, m]) => {
    const el = rows.get(v[1]);
    const few = (m < 20000 && S.lv === 'hourly') || (m < 1000 && S.lv !== 'hourly');
    el.setAttribute(
      'data-tip',
      `${v[0]} vs ${varLabel(S.cv)}\n${cmName()} = ${r.toFixed(2)}\n${fi(m)} ${lvName()}${few ? ' (fewer samples)' : ''}\nClick to inspect\n${CONFIG.PROVENANCE}`
    );
    el.classList.toggle('active-bar', S.wx === v[1]);
    const bar = el.querySelector('.track i');
    bar.style.width = `${Math.abs(r) * 100}%`;
    bar.style.background = r >= 0 ? '#cd6b5d' : '#5b8cc4';
    el.querySelector('.num').textContent = `${r >= 0 ? '+' : ''}${r.toFixed(2)}`;
  });
  $('#rkCap').textContent = rk.length
    ? `Top 10 for ${varLabel(S.cv)} in ${S.c} (${cmName()}, ${lvName()}).`
    : 'No correlation data for this city.';

  // Progressive disclosure for the full matrix
  const matBox = $('#matrixBox');
  const matBtn = $('#toggleMatrix');
  if (matBox && matBtn) {
    matBox.hidden = !S.showMatrix;
    matBtn.textContent = S.showMatrix ? 'Hide 13×13 matrix' : 'Show full 13×13 matrix';
    matBtn.setAttribute('aria-expanded', String(S.showMatrix));
  }
  if (!S.showMatrix) return;

  const G = CONFIG.GRID;
  if (matN !== G.length || !matRefs || !$('#ch').querySelector('.mx-cell')) buildMatrix(G);
  const n = G.length;
  G.forEach((a, i) => {
    const isSel = a[1] === S.cv;
    matRefs.rows[i].style.fontWeight = isSel ? '700' : '';
    matRefs.rows[i].style.fill = isSel ? 'var(--ink)' : '';
    matRefs.cols[i].style.fontWeight = isSel ? '700' : '';
    matRefs.cols[i].style.fill = isSel ? 'var(--ink)' : '';
    G.forEach((b, j) => {
      const k = i * n + j;
      const [r, m] = crv(a[1], b[1]);
      const cell = matRefs.cells[k];
      cell.style.fill = cc(r);
      cell.style.stroke = isSel ? 'var(--ink)' : 'none';
      cell.style.strokeWidth = '1.2';
      cell.setAttribute(
        'data-tip',
        `${varLabel(a[1])} vs ${varLabel(b[1])}\n${cmName()} = ${Number.isFinite(r) ? r.toFixed(2) : 'n/a'}\n` +
          `${m ? fi(m) + ' ' + lvName() + ', ' : ''}${fullRange()}\n${CONFIG.PROVENANCE}`
      );
      const t = matRefs.txt[k];
      t.textContent = Number.isFinite(r) ? r.toFixed(2).replace(/^(-?)0\./, '$1.').replace('1.00', '1') : '–';
      t.style.fill = Math.abs(r) > 0.55 ? '#ffffff' : 'var(--ink)';
    });
  });
}
