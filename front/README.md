# AirLens – frontend (FE)

Built on the data team's `data/dashboard/*.csv` (four cities, 2023-01-01 to 2026-10-31, UTC+7, modelled data).

## Run it
From the repo root: `python -m http.server`, then open http://localhost:8000/FE/ . Double-clicking `index.html` cannot read the CSVs; use the "Load data files" button then.

## Data files used
| File | Used for |
|---|---|
| `daily.csv` | trend, cards, notes, map, ranking, period and weekday filters |
| `hour_dow_pm25.csv` | hour × weekday heatmap, worst hour |
| `correlations.csv` | correlation heatmap and ranked bars |

Settings (file names, column names, cities, coordinates, variables) are at the top of `js/config.js`. Parsing lives in `buildDaily`, `buildHD`, `buildCorr` in `js/data.js`.

## What the data allows (and how the UI handles it)
- Heatmap and correlations are whole-period tables, so the period buttons do not change them (the page says so). If `hour_dow_pm25.csv` gains a `year` column, the heatmap follows the period automatically.
- A heatmap click filters by weekday (daily data). The hour is highlighted, but no hourly series exists to filter by hour. An hourly export would enable that.
- "Hours above WHO" became "Days above WHO guideline" (daily average above 15 µg/m³), because that is what the WHO guideline means and what daily data supports exactly.
- Year-by-year notes compare Jan–Oct only, since 2026 ends in October.
- Only four cities, so the map has four markers.
- No `provenance` column in the CSVs; the label comes from `CONFIG.PROVENANCE`.

## Task map
structure and data interface (`config.js`, `data.js`) . dashboard layout .  `index.html`, `css/`  `corr()` . `heat()` . period and detail controls . `map()` . city toggles . tooltips (`data-tip`) . shared state `S` and `draw()` in `main.js` . `insights()` . `trend()` . `cards()` . guide box in `index.html`.