/* Clickable summary cards. */
import { S } from '../state.js';
import { $, cards, heat, insights, map, scatter, trend } from '../charts/index.js';
import { draw } from './render.js';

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
