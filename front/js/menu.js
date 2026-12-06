/* ==========================================================================
   Dropdown menu: opens from the trigger's corner, items fade in one by one,
   a single highlight pill glides between rows, siblings FLIP on insert/remove.
   Markup: .menu > button.menu-btn + .menu-panel[role=menu] > button[role^=menuitem]
   ========================================================================== */
import { DUR, EASE, flip, reduced } from './motion.js';

const STAGGER = 25; // ms between items, starting once the shell is half open

export function initMenu(root, { beforeOpen } = {}) {
  const btn = root.querySelector('.menu-btn');
  const panel = root.querySelector('.menu-panel');
  if (!btn || !panel) return null;
  const pill = document.createElement('span');
  pill.className = 'menu-pill';
  pill.setAttribute('aria-hidden', 'true');
  panel.prepend(pill);

  let isOpen = false;
  let shellAnim = null;
  const items = () => [...panel.querySelectorAll('[role^=menuitem]')];
  const rows = () => [...panel.children].filter((n) => n !== pill);

  /* Grow from the trigger's nearest bottom corner, not the panel centre. */
  function setOrigin() {
    // Open towards the side with room: a trigger near the right edge gets a right-aligned panel.
    panel.classList.remove('to-left');
    const probe = btn.getBoundingClientRect();
    if (probe.left + panel.offsetWidth > window.innerWidth - 12) panel.classList.add('to-left');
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
    if (beforeOpen) beforeOpen();
    isOpen = true;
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
    const el = e.target.closest('[role^=menuitem]');
    if (el) movePill(el);
  });
  panel.addEventListener('pointerleave', () => {
    if (!panel.contains(document.activeElement)) movePill(null);
  });
  panel.addEventListener('focusin', (e) => {
    const el = e.target.closest('[role^=menuitem]');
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

/* Replace a native <select> with this menu. The select stays in the DOM as the source of
   truth: code that reads/sets select.value or listens to "change" keeps working. */
export function enhanceSelect(select) {
  if (!select || select.dataset.enhanced) return null;
  select.dataset.enhanced = '1';
  select.classList.add('is-enhanced');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const root = document.createElement('span');
  root.className = 'menu menu-select';
  root.innerHTML =
    '<button type="button" class="menu-btn" aria-haspopup="menu" aria-expanded="false">' +
    '<span class="menu-label"></span>' +
    '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
    '</button><div class="menu-panel" role="menu" hidden></div>';
  select.after(root);
  const label = root.querySelector('.menu-label');
  const panel = root.querySelector('.menu-panel');
  const btn = root.querySelector('.menu-btn');

  const currentText = () => select.options[select.selectedIndex]?.text ?? '';
  const refresh = () => {
    label.textContent = currentText();
  };

  /* Keep the label in step when code assigns select.value or rebuilds the options. */
  const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(select, 'value', {
    configurable: true,
    get() {
      return desc.get.call(this);
    },
    set(v) {
      desc.set.call(this, v);
      refresh();
    },
  });
  new MutationObserver(refresh).observe(select, { childList: true });
  select.addEventListener('change', refresh);

  function build() {
    panel.querySelectorAll('[role^=menuitem]').forEach((n) => n.remove());
    [...select.options].forEach((o) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', 'menuitemradio');
      item.setAttribute('aria-checked', String(o.selected));
      item.dataset.value = o.value;
      item.textContent = o.text;
      panel.append(item);
    });
  }

  const menu = initMenu(root, {
    beforeOpen: () => {
      build();
      btn.style.minWidth = '';
      panel.style.minWidth = `${btn.offsetWidth}px`;
    },
  });

  /* Once open, bring the chosen row into view and onto the focus ring. */
  btn.addEventListener('click', () => {
    if (panel.hidden) return;
    const cur = panel.querySelector('[aria-checked=true]');
    if (cur) panel.scrollTop = Math.max(0, cur.offsetTop - panel.clientHeight / 2 + cur.offsetHeight / 2);
  });

  panel.addEventListener('click', (e) => {
    const item = e.target.closest('[role^=menuitem]');
    if (!item) return;
    const changed = select.value !== item.dataset.value;
    select.value = item.dataset.value;
    menu.close(true);
    if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
  });

  refresh();
  return menu;
}

/* Multi-choice menu for picking which cities to overlay. Rows are built once and stay open
   while ticking; `sync()` repaints ticks, swatches and the button summary from app state. */
export function compareMenu(root, { cities, onToggle, onBulk }) {
  root.classList.add('menu', 'menu-multi');
  root.innerHTML =
    '<button type="button" class="menu-btn" aria-haspopup="menu" aria-expanded="false">' +
    '<span class="menu-dots" aria-hidden="true"></span><span class="menu-label"></span>' +
    '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
    '</button><div class="menu-panel" role="menu" aria-multiselectable="true" hidden>' +
    '<div class="menu-bulk"><button type="button" role="menuitem" data-act="all">Select all</button>' +
    '<button type="button" role="menuitem" data-act="none">Clear</button></div>' +
    cities
      .map(
        (c) =>
          `<button type="button" role="menuitemcheckbox" aria-checked="false" data-t="${c.name}"><i class="menu-sw"></i>${c.label}</button>`
      )
      .join('') +
    '</div>';
  const btn = root.querySelector('.menu-btn');
  const panel = root.querySelector('.menu-panel');
  const dots = root.querySelector('.menu-dots');
  const label = root.querySelector('.menu-label');
  const menu = initMenu(root, { beforeOpen: () => (panel.style.minWidth = `${btn.offsetWidth}px`) });

  panel.addEventListener('click', (e) => {
    const item = e.target.closest('[role^=menuitem]');
    if (!item) return;
    if (item.dataset.act) onBulk(item.dataset.act);
    else if (item.getAttribute('aria-disabled') !== 'true') onToggle(item.dataset.t);
  });

  function sync({ primary, selected, colorFor }) {
    let shown = 0;
    let html = '';
    panel.querySelectorAll('[data-t]').forEach((el) => {
      const n = el.dataset.t;
      const isPrimary = n === primary;
      const on = isPrimary || selected.has(n);
      const c = colorFor(n);
      el.setAttribute('aria-checked', String(on));
      el.setAttribute('aria-disabled', String(isPrimary));
      el.title = isPrimary ? 'Selected city (always shown)' : 'Show or hide this line';
      el.style.setProperty('--sw', c || 'transparent');
      if (on) {
        shown += 1;
        html += `<i style="background:${c}"></i>`;
      }
    });
    dots.innerHTML = html;
    const others = shown - 1;
    label.textContent = others <= 0 ? 'Only this city' : `+${others} ${others === 1 ? 'city' : 'cities'}`;
  }
  return { menu, sync };
}
