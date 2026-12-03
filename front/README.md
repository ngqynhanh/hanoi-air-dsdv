# AirLens — Frontend (`front/`)

Zero-dependency ES-module dashboard built over `data/dashboard/*.csv` (four cities, `2023-01-01` to `2026-10-31`, `UTC+7`, modelled data).

## Run locally

From the repository root (the folder containing `index.html`, `data/`, and `front/`):

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/>. Opening `index.html` directly via `file://` blocks `fetch()`, so always use the local server.

## Data files used

| File | Used for |
|---|---|
| `daily.csv` | Trend lines, brushable timeline, calendar heatmap, KPI cards, findings, map, city ranking, weather scatter plot |
| `hour_dow_pm25.csv` | Hour × weekday heatmap (year-filtered) and worst/least-bad hours |
| `hour_month_pm25.csv` | Hour × calendar month seasonal heatmap (year-filtered) |
| `correlations.csv` | Correlation matrix and top-10 ranked bars (Pearson & Spearman, daily & hourly) |

## Architecture

- [`index.html`](../index.html) — Editorial layout, controls, chart containers, and "How to read" modal.
- `front/css/*.css` — Plain stylesheets loaded in this order from `index.html` (the order is the cascade, so keep it):
  `base` (tokens, type, header, buttons) · `layout` (filter bar, KPI strip, tab visibility) · `charts` (figure sheets, legends, ranking, map, heatmap) · `story` (overview story, reduced motion) · `components` (tooltip, how-to modal, footer) · `landing` (docs layout, spec table, landing page) · `motion` (in-place chart transitions) · `tour` (guided tour) · `linking` (heatmap hover) · `header` · `weather` · `calendar` · `zoom` (enlarge box) · `menu` (select dropdown).
- `front/js/config.js` — City metadata, file names, variable labels, and thresholds.
- `front/js/data.js` — Parallel `fetch()`, RFC-4180 CSV parser, typed-array storage (`DB`).
- `front/js/state.js` — Shared state (`S`), year range indexing, and URL query-parameter sync.
- `front/js/motion.js` — Tween, count-up, FLIP and fade helpers; all respect `prefers-reduced-motion`.
- `front/js/charts/` — One module per figure, re-exported by `index.js`: `shared` (formatting, colours, seasons, helpers) · `brush` · `heat` · `trend` · `calendar` · `corr` (correlation bars and matrix) · `scatter` · `map` (map and ranking) · `overview` (KPI cards, story) · `insights` · `linking` (cross-figure hover highlights).
- `front/js/app/` — UI wiring, one module per area: `render` (draw, chrome, banner) · `tooltip` · `guide-modal` · `brush` · `tabs` · `controls` · `figures` · `weather` · `cities` · `kpi` · `filters`.
- `front/js/tour.js`, `front/js/zoom.js` — Guided tour engine and the enlarge-chart box.
- `front/js/menu.js` — Dropdown that replaces every select (city, trend, PM2.5, level, method, year and the landing city): corner-anchored open, staggered items, gliding hover pill (plus FLIP insert/remove helpers). The native `<select>` stays in the DOM as the source of truth.
- `front/js/main.js` — Entry point: imports the `app/` modules, creates the tour, loads data, first draw.
