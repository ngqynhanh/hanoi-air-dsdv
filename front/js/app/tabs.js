/* Tab navigation and the landing-page hand-offs. */
import { S, syncUrlFromState } from '../state.js';
import { $ } from '../charts/index.js';
import { DUR, reduced } from '../motion.js';
import { ALL_PARTS, draw, renderControlsChrome } from './render.js';
import { root } from './tooltip.js';

export function setTab(tab) {
  if (tab === S.tab) return;
  const apply = () => {
    S.tab = tab;
    renderControlsChrome();
    syncUrlFromState();
  };
  if (document.startViewTransition && !reduced()) {
    root.classList.add('vt');
    const vt = document.startViewTransition(apply);
    // A newer tab change skips this transition; that rejection is expected, not an error.
    // A newer tab change skips this transition; every promise it exposes then rejects, which is expected.
    vt.ready.catch(() => {});
    vt.updateCallbackDone.catch(() => {});
    vt.finished.catch(() => {}).then(() => root.classList.remove('vt'));
  } else {
    apply();
    const panel = $('#workspace');
    if (panel.animate && !reduced()) panel.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: DUR.base, easing: 'ease-out' });
  }
  window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
}

$('#tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tab]');
  if (!btn) return;
  setTab(btn.dataset.tab);
});

$('#tabs')?.addEventListener('keydown', (e) => {
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
  if (!keys.includes(e.key)) return;
  const btns = [...document.querySelectorAll('#tabs [data-tab]')];
  const i = btns.findIndex((b) => b.dataset.tab === S.tab);
  let n = i;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % btns.length;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + btns.length) % btns.length;
  else if (e.key === 'Home') n = 0;
  else n = btns.length - 1;
  e.preventDefault();
  setTab(btns[n].dataset.tab);
  btns[n].focus();
});

$('#jumpMap')?.addEventListener('click', () => setTab('cities'));

/* Landing page hand-offs into the explorer */
$('#brandHome')?.addEventListener('click', (e) => {
  e.preventDefault();
  setTab('overview');
});
$('#exploreBtn')?.addEventListener('click', () => setTab('timing'));

document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.go)));
$('#landCity')?.addEventListener('change', (e) => {
  S.c = e.target.value;
  draw(ALL_PARTS);
});
