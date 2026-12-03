/* Active filter chips, reset and shareable link. */
import { DB } from '../data.js';
import { S, YR, resetState, syncUrlFromState } from '../state.js';
import { $, brush, cards, heat, insights, map, scatter, trend } from '../charts/index.js';
import { ALL_PARTS, draw } from './render.js';

// F9: Dismiss individual filter chips, Reset, Copy shareable link
$('#active').onclick = (e) => {
  const btn = e.target.closest('[data-clear]');
  if (!btn) return;
  const what = btn.dataset.clear;
  if (what === 'yr') {
    S.yr = 'all';
    S.r = [...YR.all];
  } else if (what === 'row') S.row = null;
  else if (what === 'mon') S.mon = null;
  else if (what === 'season') S.season = null;
  else if (what === 'h') S.h = null;
  else if (what === 'who') S.whoHighlight = false;
  draw({
    brush: true,
    heat: true,
    trend: true,
    cal: true,
    scatter: true,
    map: true,
    cards: true,
    insights: true,
  });
};

$('#reset').onclick = () => {
  resetState(DB.meta);
  draw(ALL_PARTS);
};

$('#copyLink')?.addEventListener('click', async () => {
  const btn = $('#copyLink');
  syncUrlFromState();
  try {
    await navigator.clipboard.writeText(window.location.href);
    btn.textContent = 'Copied!';
    setTimeout(() => {
      btn.textContent = 'Copy link';
    }, 1500);
  } catch {
    prompt('Copy shareable URL:', window.location.href);
  }
});
