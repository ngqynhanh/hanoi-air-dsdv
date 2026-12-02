/* ==========================================================================
   Enlarge a chart card: the card's content moves into a large box over a
   blurred page, stays fully interactive, and moves back on close.
   ========================================================================== */
import { DUR, reduced } from './motion.js';

export function initZoom() {
  let overlay = null;
  let body = null;
  let closeBtn = null;
  let state = null;

  function build() {
    overlay = document.createElement('div');
    overlay.id = 'zoom';
    overlay.className = 'zoom';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="zoom-backdrop"></div>' +
      '<div class="zoom-box" role="dialog" aria-modal="true" aria-label="Enlarged chart">' +
      '<button type="button" class="zoom-close" aria-label="Close enlarged chart" title="Close (Esc)">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button><div class="zoom-body"></div></div>';
    document.body.appendChild(overlay);
    body = overlay.querySelector('.zoom-body');
    closeBtn = overlay.querySelector('.zoom-close');
    closeBtn.addEventListener('click', close);
    overlay.querySelector('.zoom-backdrop').addEventListener('click', close);
  }

  function onKey(e) {
    if (e.key === 'Escape' && state) {
      e.preventDefault();
      close();
    }
  }

  function open(card) {
    if (state) return;
    if (!overlay) build();
    // Keep the card's slot in the page while its content is away.
    card.style.minHeight = `${card.offsetHeight}px`;
    const nodes = [...card.children].filter((n) => !n.classList.contains('zoom-btn'));
    state = { card, nodes, lastFocus: document.activeElement };
    nodes.forEach((n) => body.appendChild(n));
    overlay.hidden = false;
    document.body.classList.add('zooming');
    requestAnimationFrame(() => overlay.classList.add('open'));
    document.addEventListener('keydown', onKey, true);
    closeBtn.focus({ preventScroll: true });
    // Charts keep drawing into the same nodes; ask them to re-measure if they listen.
    window.dispatchEvent(new Event('resize'));
  }

  function close() {
    if (!state) return;
    const { card, nodes, lastFocus } = state;
    state = null;
    overlay.classList.remove('open');
    document.removeEventListener('keydown', onKey, true);
    const finish = () => {
      nodes.forEach((n) => card.appendChild(n));
      card.style.minHeight = '';
      overlay.hidden = true;
      document.body.classList.remove('zooming');
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
      window.dispatchEvent(new Event('resize'));
    };
    if (reduced()) finish();
    else setTimeout(finish, DUR.base);
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.zoom-btn');
    if (!btn) return;
    const card = btn.closest('[data-zoomable]');
    if (card) open(card);
  });

  return { open, close };
}
