/* ==========================================================================
   Dropdown menu: opens from the trigger's corner, items fade in one by one,
   a single highlight pill glides between rows, siblings FLIP on insert/remove.
   Markup: [data-menu] > button.menu-btn + .menu-panel[role=menu] > button[role=menuitem]
   ========================================================================== */
import { DUR, EASE, flip, reduced } from './motion.js';

const STAGGER = 25; // ms between items, starting once the shell is half open

export function initMenu(root) {
  const btn = root.querySelector('.menu-btn');
  const panel = root.querySelector('.menu-panel');
  if (!btn || !panel) return null;
  const pill = document.createElement('span');
  pill.className = 'menu-pill';
  pill.setAttribute('aria-hidden', 'true');
  panel.prepend(pill);

  let isOpen = false;
  let shellAnim = null;
  let closeTimer = 0;
  const items = () => [...panel.querySelectorAll('[role=menuitem]')];
  const rows = () => [...panel.children].filter((n) => n !== pill);

  /* Grow from the trigger's nearest bottom corner, not the panel centre. */
  function setOrigin() {
    const t = btn.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    const fromLeft = p.left + p.width / 2 > t.left + t.width / 2;
    const x = (fromLeft ? t.left : t.right) - p.left;
    const y = t.bottom - p.top;
    panel.style.transformOrigin = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
  }

  function movePill(el) {
    if (!el) {
      pill.classList.remove('on');
      return;
    }
    const first = !pill.classList.contains('on');
    if (first) pill.classList.add('snap'); // appear in place, glide only afterwards
    pill.style.height = `${el.offsetHeight}px`;
    pill.style.transform = `translateY(${el.offsetTop}px)`;
    pill.classList.add('on');
    if (first) {
      pill.getBoundingClientRect();
      pill.classList.remove('snap');
    }
  }

  function open(focusFirst = false) {
    if (isOpen) return;
    isOpen = true;
    clearTimeout(closeTimer);
    if (shellAnim) shellAnim.cancel();
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    root.classList.add('is-open');
    setOrigin();
    if (!reduced() && panel.animate) {
      shellAnim = panel.animate(
        [
          { opacity: 0, transform: 'scale(0.9)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        { duration: DUR.base, easing: EASE }
      );
      items().forEach((el, i) => {
        el.animate(
          [
            { opacity: 0, transform: 'translateY(-4px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: DUR.base, delay: DUR.base / 2 + i * STAGGER, easing: EASE, fill: 'backwards' }
        );
      });
    }
    if (focusFirst) items()[0]?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
  }

  function close(returnFocus = false) {
    if (!isOpen) return;
    isOpen = false;
    btn.setAttribute('aria-expanded', 'false');
    root.classList.remove('is-open');
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    movePill(null);
    const done = () => {
      if (!isOpen) panel.hidden = true;
    };
    if (reduced() || !panel.animate) {
      done();
    } else {
      if (shellAnim) shellAnim.cancel();
      shellAnim = panel.animate(
        [
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(0.96)' },
        ],
        { duration: DUR.fast, easing: EASE }
      );
      shellAnim.onfinish = done;
      setTimeout(done, DUR.fast + 40); // backup if the animation never reports finish
    }
    if (returnFocus) btn.focus({ preventScroll: true });
  }

  function onOutside(e) {
    if (!root.contains(e.target)) close();
  }

  function onKey(e) {
    const list = items();
    const at = list.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      list[(at + step + list.length) % list.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      list[e.key === 'Home' ? 0 : list.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      close();
    }
  }

  /* Shared highlight pill follows the pointer and the keyboard focus. */
  panel.addEventListener('pointermove', (e) => {
    const el = e.target.closest('[role=menuitem]');
    if (el) movePill(el);
  });
  panel.addEventListener('pointerleave', () => {
    if (!panel.contains(document.activeElement)) movePill(null);
  });
  panel.addEventListener('focusin', (e) => {
    const el = e.target.closest('[role=menuitem]');
    if (el) movePill(el);
  });

  btn.addEventListener('click', () => (isOpen ? close() : open()));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && !isOpen) {
      e.preventDefault();
      open(true);
    }
  });

  /* Insert / remove a row; the rows around it slide instead of jumping. */
  function insertRow(el, before = null) {
    movePill(null);
    flip(rows(), () => panel.insertBefore(el, before));
    if (!reduced() && el.animate) {
      el.animate(
        [
          { opacity: 0, transform: 'translateY(-6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: DUR.base, easing: EASE }
      );
    }
  }

  function removeRow(el) {
    movePill(null);
    const finish = () => flip(rows().filter((n) => n !== el), () => el.remove());
    if (reduced() || !el.animate) {
      finish();
      return;
    }
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUR.fast, easing: EASE }).onfinish = finish;
  }

  return { open, close, insertRow, removeRow, items, panel };
}

/* The header Actions menu: forwards to controls that already exist in the page. */
export function initActionsMenu() {
  const root = document.querySelector('#actionsMenu');
  const menu = root && initMenu(root);
  if (!menu) return;

  menu.panel.addEventListener('click', (e) => {
    const item = e.target.closest('[role=menuitem]');
    if (!item) return;
    if (item.dataset.copy !== undefined) {
      copyLink(item);
      return;
    }
    menu.close();
    const target = item.dataset.forward && document.querySelector(item.dataset.forward);
    if (target) target.click();
  });

  async function copyLink(item) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(window.location.href);
      ok = true;
    } catch {
      /* fall through to the existing prompt-based fallback */
    }
    if (!ok) {
      menu.close();
      document.querySelector('#copyLink')?.click();
      return;
    }
    const note = document.createElement('div');
    note.className = 'menu-note';
    note.setAttribute('role', 'status');
    note.textContent = 'Link copied to clipboard';
    menu.insertRow(note, item.nextElementSibling);
    setTimeout(() => menu.removeRow(note), 1300);
    setTimeout(() => menu.close(), 1750);
  }
}
