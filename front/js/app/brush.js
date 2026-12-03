/* Brushable timeline: drag handles or the window, snap to months. */
import { DB } from '../data.js';
import { S } from '../state.js';
import { $, brush, cards, heat, insights, map, scatter, trend } from '../charts/index.js';
import { DUR, cancelTween, lerp, tween } from '../motion.js';
import { draw } from './render.js';

const brushSvg = $('#brush');
let dragMode = null; // 'start' | 'end' | 'window'
let dragOriginDay = 0;
let dragOriginRange = [0, 0];
let brushRaf = null;

function dayFromClientX(clientX) {
  const rect = brushSvg.getBoundingClientRect();
  const norm = Math.max(0, Math.min(1, (clientX - rect.left - 8) / Math.max(1, rect.width - 16)));
  return Math.round(norm * (DB.days - 1));
}

brushSvg?.addEventListener('pointerdown', (e) => {
  if (!DB.days) return;
  const h = e.target.closest('[data-handle]');
  if (!h) return;
  cancelTween('snap');
  dragMode = h.dataset.handle;
  dragOriginDay = dayFromClientX(e.clientX);
  dragOriginRange = [...S.r];
  brushSvg.setPointerCapture(e.pointerId);
  e.preventDefault();
});

brushSvg?.addEventListener('pointermove', (e) => {
  if (!dragMode) return;
  const d = dayFromClientX(e.clientX);
  if (dragMode === 'start') {
    S.r[0] = Math.min(d, S.r[1] - 1);
  } else if (dragMode === 'end') {
    S.r[1] = Math.max(d, S.r[0] + 1);
  } else if (dragMode === 'window') {
    const span = dragOriginRange[1] - dragOriginRange[0];
    let delta = d - dragOriginDay;
    if (dragOriginRange[0] + delta < 0) delta = -dragOriginRange[0];
    if (dragOriginRange[1] + delta > DB.days - 1) delta = DB.days - 1 - dragOriginRange[1];
    S.r = [dragOriginRange[0] + delta, dragOriginRange[0] + delta + span];
  }
  S.yr = 'custom';
  if (!brushRaf) {
    brushRaf = requestAnimationFrame(() => {
      brushRaf = null;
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
    });
  }
});

export const FULL_BRUSH = { brush: true, heat: true, trend: true, cal: true, scatter: true, map: true, cards: true, insights: true };

function monthStart(d) {
  const m = DB.meta[d];
  let i = d;
  while (i > 0 && DB.meta[i - 1].y === m.y && DB.meta[i - 1].m === m.m) i--;
  return i;
}
function monthEnd(d) {
  const m = DB.meta[d];
  let i = d;
  while (i < DB.days - 1 && DB.meta[i + 1].y === m.y && DB.meta[i + 1].m === m.m) i++;
  return i;
}

// Snap the released window to the nearest month boundaries, animated (6.4)
function snapBrush() {
  const [a, b] = S.r;
  const s1 = monthStart(a);
  const s2 = Math.min(monthEnd(a) + 1, DB.days - 1);
  const e1 = monthEnd(b);
  const e2 = Math.max(monthStart(b) - 1, 0);
  const s = Math.abs(a - s1) <= Math.abs(s2 - a) ? s1 : s2;
  const e = Math.abs(b - e1) <= Math.abs(e2 - b) ? e1 : e2;
  if (e <= s || (s === a && e === b)) return;
  tween(
    'snap',
    DUR.base,
    (t) => {
      S.r = [Math.round(lerp(a, s, t)), Math.round(lerp(b, e, t))];
      brush();
    },
    () => {
      S.r = [s, e];
      draw(FULL_BRUSH);
    }
  );
}

const stopBrush = () => {
  if (!dragMode) return;
  dragMode = null;
  if (S.yr === 'custom') snapBrush();
};
brushSvg?.addEventListener('pointerup', stopBrush);
brushSvg?.addEventListener('pointercancel', stopBrush);
