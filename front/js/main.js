/* AirLens entry point: wires the modules in front/js/app/ together and loads the data. */
import { DB, loadData } from './data.js';
import { S } from './state.js';
import { $, col } from './charts/index.js';
import { createTour } from './tour.js';
import { initZoom } from './zoom.js';
import { enhanceSelect } from './menu.js';
import { FULL_BRUSH } from './app/brush.js';
import { ALL_PARTS, draw, setBanner, setup } from './app/render.js';
import { setTab } from './app/tabs.js';
import './app/tooltip.js';
import './app/guide-modal.js';
import './app/controls.js';
import './app/figures.js';
import './app/weather.js';
import './app/cities.js';
import './app/kpi.js';
import './app/filters.js';

// Guided tour: cursor + spotlight; every change is rolled back when it ends
const snapshotState = () => ({ ...S, cmp: new Set(S.cmp), thr: new Set(S.thr), r: [...S.r] });
const tour = createTour({
  ready: () => !!DB.days,
  getTab: () => S.tab,
  setTab,
  snapshot: snapshotState,
  restore: (snap) => {
    Object.assign(S, snap, { cmp: new Set(snap.cmp), thr: new Set(snap.thr), r: [...snap.r] });
    draw(ALL_PARTS);
  },
  setRange: (f0, f1) => {
    S.yr = 'custom';
    S.r = [Math.round(f0 * (DB.days - 1)), Math.round(f1 * (DB.days - 1))];
    draw(FULL_BRUSH);
  },
});
initZoom();
['#city', '#agg', '#cv', '#lv', '#cm', '#landCity', '#calyr'].forEach((id) => enhanceSelect($(id)));
$('#openGuide')?.addEventListener('click', () => tour.start());
$('#landGuide')?.addEventListener('click', () => tour.start());

$('#leg').style.background = `linear-gradient(90deg,${[10, 15, 25, 35, 55, 80]
  .map((v, i) => `${col(v)} ${i * 20}%`)
  .join(',')})`;

loadData()
  .then(() => {
    setup();
    setBanner();
    draw(ALL_PARTS);
  })
  .catch((err) => {
    document.body.classList.remove('loading');
    setBanner(
      `No data loaded (${err.message}). Run "python3 -m http.server 8000" from the repo root and open http://127.0.0.1:8000/ — or open the project on GitHub.`,
      true
    );
  });
