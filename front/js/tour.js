/* ==========================================================================
   Guided tour: a cursor walks to each control, performs the action for real,
   the target is spot-lit and everything else is dimmed, a card explains it.
   Everything the tour changes is rolled back when it ends.
   ========================================================================== */
import { DUR, reduced } from './motion.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (sel) => document.querySelector(sel);

const CURSOR_SVG =
  '<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 8-6 1.6L9.8 19 5 3z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>';

export function createTour(ctx) {
  let root = null;
  let els = {};
  let idx = 0;
  let run = 0; // increments on every step change so stale async work stops
  let baseline = null;
  let open = false;
  let cursor = { x: 0, y: 0 };
  let raf = 0;
  let lastFocus = null;
  let actState = 'none'; // 'none' | 'running' | 'done' for the current step
  let actPromise = null;

  const click = (el) => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  const hover = (el, fx = 0.5, fy = 0.5) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    el.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width * fx, clientY: r.top + r.height * fy })
    );
  };

  /* ------------------------------ steps ------------------------------ */
  const steps = [
    {
      tab: 'timing',
      target: () => q('#tabs'),
      title: 'Pick a question',
      text: 'Each view answers one question. Overview is the summary, and All views puts everything on a single page.',
    },
    {
      target: () => q('.view-head .spec'),
      title: 'Always know what you are looking at',
      text: 'This table states the city, period and filters in play, plus a one-line finding that updates with them.',
    },
    {
      target: () => q('#city + .menu'),
      point: () => q('#city + .menu .menu-btn'),
      act: async () => {
        click(q('#city + .menu .menu-btn'));
        await sleep(1100);
        click(q('#city + .menu .menu-btn'));
      },
      title: 'Choose a city',
      text: 'Nine cities are available. Open the list, pick one, and every chart switches to it. The other pickers (Trend, PM2.5, Level, Method) open the same way.',
    },
    {
      target: () => q('#yrs'),
      point: () => q('#yrs [data-y="2025"]'),
      act: async () => click(q('#yrs [data-y="2025"]')),
      title: 'Choose a period',
      text: 'Pick a year and every chart redraws together. Watch the heatmap colours shift as 2025 is selected.',
    },
    {
      target: () => q('.card-hm'),
      point: () => q('#hm .hm-cell[data-r="2"][data-h="20"]'),
      act: async () => click(q('#hm .hm-cell[data-r="2"][data-h="20"]')),
      title: 'Click a cell to filter',
      text: 'Each cell is one hour of one weekday. Clicking Wednesday 20:00 filters the other charts to Wednesdays and marks that hour.',
    },
    {
      target: () => q('#active'),
      title: 'Your filters become chips',
      text: 'Solid chips filter the data. The dashed chip only highlights an hour on the heatmap. Press × on any chip to remove it.',
    },
    {
      target: () => q('#hmScale'),
      point: () => q('#hmScale [data-hs="abs"]'),
      act: async () => click(q('#hmScale [data-hs="abs"]')),
      title: 'Two ways to colour the heatmap',
      text: "'This city's range' stretches the colours so the daily pattern shows. 'Fixed WHO scale' keeps one colour meaning one level everywhere, which is how you judge safety.",
    },
    {
      target: () => q('.card-cal'),
      point: () => q('#cal .cal-day[data-cal-date="2025-01-15"]') || q('#cal .cal-day'),
      act: async () => hover(q('#cal .cal-day[data-cal-date="2025-01-15"]') || q('#cal .cal-day')),
      title: 'Every day at a glance',
      text: 'Hover a day for its value. Click a day or a month name to zoom the trend chart into that month.',
    },
    {
      tab: 'trends',
      target: () => q('#tr'),
      point: () => q('#tr'),
      pointAt: [0.62, 0.45],
      act: async () => hover(q('#tr #ov') || q('#tr'), 0.62, 0.5),
      title: 'Read the trend',
      text: 'Hover for exact values, click a point to zoom in. The dashed lines are the 15, 35 and 55 µg/m³ thresholds.',
    },
    {
      target: () => q('#chips'),
      point: () => q('#chips .menu-btn'),
      act: async () => {
        click(q('#chips .menu-btn'));
        await sleep(500);
        const b = q('#chips [data-t="Can Tho"]');
        click(b);
        await sleep(900);
        click(b);
        await sleep(400);
        click(q('#chips .menu-btn'));
      },
      title: 'Compare cities',
      text: 'Open Compare with and tick up to eight other cities, or use Select all and Clear. Each city keeps its own colour, a removed line fades out and a new one draws in. The thick line is always your selected city.',
    },
    {
      target: () => q('.ctl-brush'),
      point: () => q('#brush'),
      act: async () => ctx.setRange(0.3, 0.62),
      title: 'Slice the timeline',
      text: 'Drag the window or its handles to look at any span. When you let go, it snaps to whole months.',
    },
    {
      tab: 'cities',
      target: () => q('#metricToggle'),
      point: () => q('#metricToggle [data-metric="above55"]'),
      act: async () => click(q('#metricToggle [data-metric="above55"]')),
      title: 'Rank the cities two ways',
      text: 'Switch to days above 55 µg/m³ and the ranking of all nine cities re-sorts, with the bars sliding to their new positions.',
    },
    {
      target: () => q('.card-map'),
      point: () => q('#mk g[data-c="Da Nang"]'),
      act: async () => click(q('#mk g[data-c="Da Nang"]')),
      title: 'Click the map to switch city',
      text: 'Selecting a city here changes every chart. Scroll to zoom into crowded areas like the north, and drag to pan. The ring pulses on the city you are viewing.',
    },
    {
      target: () => q('.card-map .zoom-btn'),
      point: () => q('.card-map .zoom-btn'),
      title: 'Enlarge any chart',
      text: 'The magnifier in a card corner opens that chart full size. The map, heatmap, calendar and correlation views all have one.',
    },
    {
      tab: 'weather',
      target: () => q('.card-scatter'),
      point: () => q('#wxpills [data-wx="wind_speed_10m"]'),
      act: async () => click(q('#wxpills [data-wx="wind_speed_10m"]')),
      title: 'What moves with PM2.5',
      text: 'Choose a weather variable and the dots glide to new positions. Colour shows the season, and clicking a season filters every chart.',
    },
    {
      target: () => q('.act-right'),
      title: 'Share or start over',
      text: 'Copy link stores your exact view in the address so anyone can open it. Reset returns everything to the defaults. Your own view is restored when this tour ends.',
    },
  ];

  /* ------------------------------ DOM ------------------------------ */
  function build() {
    root = document.createElement('div');
    root.id = 'tour';
    root.hidden = true;
    root.innerHTML =
      '<div class="tour-shield"></div>' +
      '<div class="tour-spot"></div>' +
      `<div class="tour-cursor">${CURSOR_SVG}<i class="tour-ripple"></i></div>` +
      '<div class="tour-card" role="dialog" aria-modal="true" aria-label="Guided tour" aria-live="polite">' +
      '<div class="tour-meta"></div><h3 class="tour-title"></h3><p class="tour-text"></p>' +
      '<div class="tour-dots" aria-hidden="true"></div>' +
      '<div class="tour-actions"><button type="button" class="skip">Skip tour</button><span class="grow"></span>' +
      '<button type="button" class="back">Back</button><button type="button" class="primary next">Next</button></div></div>';
    document.body.appendChild(root);
    els = {
      spot: root.querySelector('.tour-spot'),
      cursor: root.querySelector('.tour-cursor'),
      ripple: root.querySelector('.tour-ripple'),
      card: root.querySelector('.tour-card'),
      meta: root.querySelector('.tour-meta'),
      title: root.querySelector('.tour-title'),
      text: root.querySelector('.tour-text'),
      dots: root.querySelector('.tour-dots'),
      back: root.querySelector('.back'),
      next: root.querySelector('.next'),
    };
    root.querySelector('.skip').addEventListener('click', () => stop());
    els.back.addEventListener('click', () => go(idx - 1, true));
    els.next.addEventListener('click', () => (idx >= steps.length - 1 ? stop() : go(idx + 1)));
  }

  function setSpot(el) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(4, r.left - pad);
    const top = Math.max(4, r.top - pad);
    els.spot.style.left = `${left}px`;
    els.spot.style.top = `${top}px`;
    els.spot.style.width = `${Math.min(innerWidth - left - 4, r.width + pad * 2)}px`;
    els.spot.style.height = `${Math.min(innerHeight - top - 4, r.height + pad * 2)}px`;
    placeCard(r);
  }

  function placeCard(r) {
    const card = els.card;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const m = 16;
    const vw = innerWidth;
    const vh = innerHeight;
    const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
    let left;
    let top;
    if (vw < 640) {
      left = 12;
      top = r.top + r.height / 2 > vh / 2 ? 60 : vh - ch - 12;
    } else if (r.bottom + m + ch <= vh - 12) {
      top = r.bottom + m;
      left = clamp(r.left, 12, vw - cw - 12);
    } else if (r.top - m - ch >= 56) {
      top = r.top - m - ch;
      left = clamp(r.left, 12, vw - cw - 12);
    } else if (r.right + m + cw <= vw - 12) {
      left = r.right + m;
      top = clamp(r.top, 56, vh - ch - 12);
    } else if (r.left - m - cw >= 12) {
      left = r.left - m - cw;
      top = clamp(r.top, 56, vh - ch - 12);
    } else {
      left = vw - cw - 20;
      top = vh - ch - 20;
    }
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  async function moveCursor(el, fx = 0.5, fy = 0.5) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width * fx;
    const y = r.top + r.height * fy;
    const dist = Math.hypot(x - cursor.x, y - cursor.y);
    const ms = reduced() ? 0 : Math.min(1100, 380 + dist * 0.9);
    els.cursor.style.transitionDuration = `${ms}ms`;
    els.cursor.style.transform = `translate(${x}px, ${y}px)`;
    cursor = { x, y };
    await sleep(ms + 40);
  }

  async function ripple() {
    if (reduced()) return;
    els.ripple.classList.remove('go');
    void els.ripple.offsetWidth;
    els.ripple.classList.add('go');
    await sleep(260);
  }

  function renderDots() {
    els.dots.innerHTML = steps.map((_, i) => `<i class="${i === idx ? 'on' : i < idx ? 'done' : ''}"></i>`).join('');
  }

  function track() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const el = steps[idx] && steps[idx].target();
      if (open && el) setSpot(el);
    });
  }

  /* ------------------------------ flow ------------------------------ */
  async function prepare(step) {
    if (step.tab && ctx.getTab() !== step.tab) {
      ctx.setTab(step.tab);
      await sleep(reduced() ? 60 : 480);
    }
  }

  async function go(i, replay = false) {
    if (i < 0 || i >= steps.length) return;
    const my = ++run;
    els.next.disabled = true;
    els.back.disabled = true;

    // Moving on early must not skip the action the previous step was about to perform.
    const prev = steps[idx];
    if (!replay && prev && prev.act && idx < i) {
      if (actState === 'running') await actPromise;
      else if (actState !== 'done') await prev.act();
    }
    actState = 'none';
    actPromise = null;

    if (replay) {
      // Going back: restore the starting view, then silently redo every earlier action.
      ctx.restore(baseline);
      await sleep(80);
      for (let k = 0; k < i; k++) {
        await prepare(steps[k]);
        if (steps[k].act) await steps[k].act();
        await sleep(30);
      }
    }
    if (my !== run) return;

    idx = i;
    const step = steps[i];
    await prepare(step);
    if (my !== run) return;

    els.meta.textContent = `Step ${i + 1} of ${steps.length}`;
    els.title.textContent = step.title;
    els.text.textContent = step.text;
    els.next.textContent = i === steps.length - 1 ? 'Done' : 'Next';
    renderDots();

    const target = step.target();
    if (!target) {
      els.next.disabled = false;
      els.back.disabled = i === 0;
      return;
    }
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    await sleep(60);
    setSpot(target);
    els.card.classList.add('show');
    els.next.disabled = false;
    els.back.disabled = i === 0;
    els.next.focus({ preventScroll: true });

    const point = step.point ? step.point() : target;
    if (point) {
      if (point !== target) point.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const [fx, fy] = step.pointAt || [0.5, 0.5];
      await moveCursor(point, fx, fy);
      if (my !== run) return;
      if (step.act) {
        await ripple();
        actState = 'running';
        actPromise = Promise.resolve(step.act()).then(() => {
          actState = 'done';
        });
        await actPromise;
        await sleep(reduced() ? 0 : 520);
        if (my !== run) return;
        setSpot(step.target());
      }
    }
  }

  function onKey(e) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      stop();
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      if (e.target.closest && e.target.closest('.skip, .back')) return;
      e.preventDefault();
      if (!els.next.disabled) els.next.click();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (!els.back.disabled) els.back.click();
    }
  }

  function start() {
    if (open || !ctx.ready()) return;
    if (!root) build();
    open = true;
    lastFocus = document.activeElement;
    baseline = ctx.snapshot();
    root.hidden = false;
    document.body.classList.add('touring');
    cursor = { x: innerWidth - 90, y: innerHeight - 90 };
    els.cursor.style.transitionDuration = '0ms';
    els.cursor.style.transform = `translate(${cursor.x}px, ${cursor.y}px)`;
    els.card.classList.remove('show');
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', track);
    window.addEventListener('scroll', track, true);
    go(0);
  }

  function stop() {
    if (!open) return;
    open = false;
    run += 1;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', track);
    window.removeEventListener('scroll', track, true);
    root.hidden = true;
    document.body.classList.remove('touring');
    const tipEl = q('#tip');
    if (tipEl) tipEl.classList.remove('show');
    ctx.restore(baseline);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  return { start, stop, isOpen: () => open, DUR };
}
