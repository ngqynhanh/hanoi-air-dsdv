/* City ranking and map: metric toggle and hover linking. */
import { S } from '../state.js';
import { $, clearLinkedHighlights, highlightCityHover, map } from '../charts/index.js';
import { ALL_PARTS, draw } from './render.js';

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
