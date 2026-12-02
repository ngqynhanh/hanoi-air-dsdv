/* ==========================================================================
   Motion helpers — purposeful transitions only (DSDV 6.4).
   - Every helper degrades to an instant update under prefers-reduced-motion.
   - A new tween with the same key cancels the running one (never queues).
   ========================================================================== */

export const DUR = { fast: 120, base: 220, slow: 400 };
export const EASE = 'cubic-bezier(.2,.7,.2,1)';

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);

const running = new Map();

export function cancelTween(key) {
  const r = running.get(key);
  if (r) {
    cancelAnimationFrame(r.id);
    running.delete(key);
  }
}

/** rAF tween: onFrame(eased 0..1). Same key => previous tween is cancelled. */
export function tween(key, dur, onFrame, onDone) {
  cancelTween(key);
  if (reduced() || dur <= 0) {
    onFrame(1);
    if (onDone) onDone();
    return;
  }
  const t0 = performance.now();
  const rec = { id: 0 };
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    onFrame(easeOut(p));
    if (p < 1) {
      rec.id = requestAnimationFrame(step);
    } else {
      running.delete(key);
      if (onDone) onDone();
    }
  };
  running.set(key, rec);
  rec.id = requestAnimationFrame(step);
}

/**
 * Set an element's text; if both old and new start with a number, count
 * from old to new. Returns true when the text changed.
 */
export function setValue(el, text) {
  const prev = el.textContent;
  if (prev === text) return false;
  const re = /^(-?\d+(?:\.\d+)?)(.*)$/;
  const a = prev.match(re);
  const b = text.match(re);
  if (a && b && !prev.includes(':') && !text.includes(':') && !reduced()) {
    const dec = (b[1].split('.')[1] || '').length;
    const from = Number(a[1]);
    const to = Number(b[1]);
    tween(el, DUR.base, (t) => {
      el.textContent = `${lerp(from, to, t).toFixed(dec)}${b[2]}`;
    }, () => {
      el.textContent = text;
    });
  } else {
    cancelTween(el);
    el.textContent = text;
  }
  return true;
}

/** One-shot attention ring for a value that just changed. */
export function flash(el) {
  if (reduced() || !el.animate) return;
  el.animate(
    [{ boxShadow: 'inset 0 0 0 2px var(--accent)' }, { boxShadow: 'inset 0 0 0 0 transparent' }],
    { duration: DUR.slow, easing: EASE }
  );
}

/**
 * FLIP reorder: measure, run mutate() (which reorders the DOM), then slide each
 * element from its old position to its new one.
 */
export function flip(els, mutate) {
  els.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  const first = els.map((el) => el.getBoundingClientRect().top);
  mutate();
  if (reduced()) return;
  els.forEach((el, i) => {
    if (el.style.display === 'none') return;
    const dy = first[i] - el.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
      duration: DUR.base,
      easing: EASE,
    });
  });
}

/** Soft re-entry for content that is replaced wholesale (small charts, text blocks). */
export function fadeIn(el, from = 0.25) {
  if (!el || reduced() || !el.animate) return;
  el.animate([{ opacity: from }, { opacity: 1 }], { duration: DUR.base, easing: EASE });
}
