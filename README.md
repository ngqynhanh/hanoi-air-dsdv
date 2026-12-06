# AirLens

Web dashboard and reproducible data pipeline exploring hourly modelled air quality and weather across nine Vietnamese centrally-run cities (**Hanoi**, **Ho Chi Minh City**, **Hai Phong**, **Da Nang**, **Can Tho**, **Hue**, **Dong Nai**, **Quang Ninh** and **Bac Ninh**) from `2023-01-01` to `2026-11-30` (`UTC+7`).

## Run the dashboard

From the repository root:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8000/>. Opening `index.html` directly via `file://` does not work because the browser blocks `fetch()`; always use a local server.

## Run the data pipeline

Install dependencies with `pip install -r requirements.txt`, then run in order from the project root:

```bash
python3 scripts/01_collect_data.py     # download raw air-quality + weather data
python3 scripts/02_inspect_raw.py      # inspect raw data -> docs/data_inspection_summary.md
python3 scripts/03_clean_merge.py      # clean, convert to UTC+7, merge -> data/clean/
python3 scripts/04_process_stats.py    # compute daily/monthly/hourly stats & correlations -> data/processed/
python3 scripts/05_export_dashboard.py # export compact dashboard CSVs -> data/dashboard/
```

| Stage | Deliverable | Where |
|---|---|---|
| W1 Review API | API/source notes and variable list | `docs/api_source_notes.md` |
| W1 Collect | Raw air-quality & weather datasets | `data/raw/air_quality_<city>.csv`, `weather_<city>.csv` |
| W1 Inspect | Data inspection summary | `docs/data_inspection_summary.md` |
| W2 Clean & Align | Cleaning script, merged hourly dataset, outlier log | `scripts/03_clean_merge.py`, `data/clean/outlier_review.csv`, `docs/cleaning_report.md` |
| W2 Aggregate & Correlate | Processed tables, correlations, reports | `data/processed/*`, `docs/summary_statistics.md`, `docs/correlation_notes.md` |
| Dashboard Export | Compact CSVs read by the web app | `data/dashboard/*.csv` |

## Conventions

- Settings (cities, period, variables, valid ranges) live in `scripts/config.py`.
- `datetime_local`: ISO 8601 with explicit offset, Vietnam time (`2023-01-01T00:00:00+07:00`).
- `aq_missing`, `wx_missing`, `aq_invalid`, `wx_invalid`, `aq_outlier`: `;`-separated variable names flagged per row. Missing/invalid values stay `NaN` (never replaced by `0`); outliers are flagged for review and kept.
- `aq_source`, `weather_source`, `data_type`: provenance (all values are modelled CAMS / ECMWF output, not ground sensor readings).
- `daily_stats.csv` / `monthly_stats.csv`: long tables (`city × period × variable`) with `mean, max, min, total, n_obs, expected_hours, coverage_pct, unit` (`total` is populated for cumulative variables such as `precipitation`).

## Tests

```bash
pytest
```
