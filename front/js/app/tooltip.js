/* Tooltips (hover on desktop, tap on touch). */
import { $ } from '../charts/index.js';

const tip = $('#tip');
['pointermove', 'pointerdown'].forEach((ev) => {
  document.addEventListener(ev, (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t || !t.dataset.tip) {
      tip.classList.remove('show');
      return;
    }
    tip.textContent = t.dataset.tip;
    tip.classList.add('show');
    const left = Math.max(8, Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 10));
    const top = Math.max(8, Math.min(e.clientY + 14, window.innerHeight - tip.offsetHeight - 8));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  });
});

export const root = document.documentElement;
