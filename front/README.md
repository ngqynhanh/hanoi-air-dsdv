# AirLens — Frontend (`front/`)

Zero-dependency ES-module dashboard built over `data/dashboard/*.csv` (four cities, `2023-01-01` to `2026-10-31`, `UTC+7`, modelled data).

## Run locally

From the repository root (the folder containing `index.html`, `data/`, and `front/`):

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/>. Opening `index.html` directly via `file://` blocks `fetch()`, so use the **Load CSVs** button in the top navigation bar to select the files from `data/dashboard/`.

## Data files used

| File | Used for |
|---|---|
| `daily.csv` | Trend lines, brushable timeline, calendar heatmap, KPI cards, findings, map, city ranking, weather scatter plot |
| `hour_dow_pm25.csv` | Hour × weekday heatmap (year-filtered) and worst/least-bad hours |
| `hour_month_pm25.csv` | Hour × calendar month seasonal heatmap (year-filtered) |
| `correlations.csv` | Correlation matrix and top-10 ranked bars (Pearson & Spearman, daily & hourly) |

## Architecture

- [`index.html`](../index.html) — Editorial layout, controls, chart containers, and "How to read" modal.
- `front/css/styles.css` — Warm Paper (light) & Ink Observatory (dark) design tokens, typography, and responsive layout.
- `front/js/config.js` — City metadata, file names, variable labels, and thresholds.
- `front/js/data.js` — Parallel `fetch()`, RFC-4180 CSV parser, typed-array storage (`DB`).
- `front/js/state.js` — Shared state (`S`), year range indexing, and URL query-parameter sync.
- `front/js/charts.js` — Pure SVG visualizations (brush strip, heatmaps, trend chart, calendar grid, correlation matrix, scatter plot, Vietnam map, rankings, cards, insights).
- `front/js/main.js` — Event wiring, scoped redraws, theme persistence, and offline CSV upload.
