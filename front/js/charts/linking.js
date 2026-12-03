import { S } from '../state.js';

/* ============================================================================
   Lightweight Cross-Figure Hover Linking (zero SVG rebuilds, 60fps)
   ============================================================================ */
export function highlightCityHover(cityName) {
  document.querySelectorAll('.trend-line').forEach((el) => {
    const match = el.dataset.trendCity === cityName;
    el.style.opacity = match ? '1' : '0.18';
    el.style.strokeWidth = match ? '3.4' : '1.2';
  });
  document.querySelectorAll('#mk g[data-city-hover], #rank .bar[data-city-hover]').forEach((el) => {
    el.style.opacity = el.dataset.cityHover === cityName ? '1' : '0.35';
  });
}

export function highlightCalendarKey(key) {
  const isMonth = key.length === 7;
  const isYear = key.length === 4;
  document.querySelectorAll('#cal .cal-day').forEach((el) => {
    const match = isMonth ? el.dataset.calYm === key : isYear ? el.dataset.calYm.startsWith(key) : el.dataset.calDate === key;
    el.style.stroke = match ? 'var(--ink)' : 'none';
    el.style.strokeWidth = match ? '1.3' : '0';
  });
}

export function highlightHeatmapMatch(rowIdx) {
  document.querySelectorAll('#cal .cal-day').forEach((el) => {
    const val = S.hmMode === 'month' ? Number(el.dataset.calMo) : Number(el.dataset.calDow);
    el.style.stroke = val === rowIdx ? 'var(--ink)' : 'none';
    el.style.strokeWidth = val === rowIdx ? '1.1' : '0';
  });
}

export function clearLinkedHighlights() {
  document.querySelectorAll('.trend-line').forEach((el) => {
    el.style.opacity = '';
    el.style.strokeWidth = '';
  });
  document.querySelectorAll('#mk g[data-city-hover], #rank .bar[data-city-hover]').forEach((el) => {
    el.style.opacity = '';
  });
  document.querySelectorAll('#cal .cal-day').forEach((el) => {
    el.style.stroke = 'none';
    el.style.strokeWidth = '0';
  });
}
