# API / source notes and variable list

Week 1 deliverable. Everything below was confirmed against live API responses
(see `data/raw/collection_metadata.json`); settings live in `scripts/config.py`.

## 1. Sources

| | Air quality | Historical weather |
|---|---|---|
| API | Open-Meteo Air Quality API | Open-Meteo Historical Weather API |
| Endpoint | `https://air-quality-api.open-meteo.com/v1/air-quality` | `https://archive-api.open-meteo.com/v1/archive` |
| Underlying data | CAMS global atmospheric composition model (Copernicus) | Reanalysis, "best match" of ECMWF models (ERA5 family / IFS) |
| Nature of values | **Modelled**, not station measurements | **Modelled** (reanalysis), not station measurements |
| Time step | Hourly | Hourly |
| API key | Not required (free, non-commercial use, rate limited) | Not required |
| Docs | https://open-meteo.com/en/docs/air-quality-api | https://open-meteo.com/en/docs/historical-weather-api |

Licence/attribution: Open-Meteo data is CC BY 4.0; CAMS and ERA5 require crediting
Copernicus. The report and the AirLens footer should cite both.

## 2. Request parameters used

| Parameter | Value | Note |
|---|---|---|
| `latitude`, `longitude` | lattice points inside each province, several per request (section 3) | API snaps to the nearest model grid cell |
| `start_date`, `end_date` | `2022-12-31` to `2026-11-30` | requested per calendar year to keep calls small |
| `hourly` | comma-separated variable list (section 4) | |
| `timezone` | `GMT` | raw files stay in UTC; conversion to UTC+7 is done in cleaning |

Other endpoints/parameters available but not used yet: `current=` (current conditions) and
`forecast_days=` on the air-quality endpoint (optional "short forecast view" feature);
`past_days=`; `domains=cams_global`.

Rate limit: the free tier counts weighted calls (long periods / many variables weigh more).
The collector waits 3 s between calls and retries with back-off on HTTP 429.

## 3. Cities and spatial averaging

Each "city" is a **province-wide, area-weighted mean**, not a single point. The nine
centrally-run cities are their post-2025 provinces, with boundaries from
`front/assets/vn-provinces-34.geojson`. Dong Nai, Quang Ninh and Bac Ninh became
centrally-run cities on 30 Apr, 1 Sep and 20 Sep 2026; data covers the whole period
anyway.

How `scripts/01_collect_data.py` builds each series:

1. Lay a 0.2° lattice (about 22 km) over the province and keep the points inside the
   boundary (`SAMPLE_STEP_DEG` in `scripts/config.py`).
2. Probe the air-quality API for one week (1–7 Jan 2025) at every point. Points whose
   PM2.5, O3 and CO series are identical are treated as one cell. In practice every 0.2°
   point returned its own series (126 points → 126 cells), so no points were merged.
3. Air quality: fetch the full period once per cell, at the lattice point nearest the
   cell's centre.
4. Weather: to keep within the free API quota, use a coarser 0.4° grid
   (`WEATHER_STEP_DEG`): the lattice is grouped into 2×2 blocks and one point per block
   is fetched (58 points in total), weighted by the number of lattice points in the block.
   Weather varies more smoothly in space than pollution, so the loss of detail is small.
5. Average hour by hour, weighting each cell/block by its number of lattice points (a proxy
   for the share of the province's area). Wind direction is averaged as unit vectors.
   Missing values are skipped and the weights renormalised.

Every lattice point, its cell, and the cell weights are in `data/raw/sample_points.csv`;
the per-city summary is in `docs/data_inspection_summary.md`.

Why province means instead of centre points: sampled at their centre cities, Bac Ninh and
Bien Hoa (Dong Nai) fall in the same CAMS cell as Hanoi and Ho Chi Minh City and got
identical air-quality series. Averaging over the whole province gives each city its own
series and puts all nine on the same definition.

What this changes when reading the numbers:

- A province mean includes rural and coastal areas, so it is usually lower than the
  urban core. Ho Chi Minh City now includes the former Binh Duong and Ba Ria–Vung Tau,
  Hanoi includes its outer districts.
- Cells on a border count for each province they overlap.
- `us_aqi` is averaged like the other variables. That is an approximation, since AQI is
  not linear in concentration.
- The lat/lon in `CITIES` (config) are only where the map marker sits.

## 4. Variable list

### Air quality (10 variables)

| API name | Meaning | Unit | Availability in our period |
|---|---|---|---|
| `pm2_5` | Particulate matter < 2.5 µm | µg/m³ | complete |
| `pm10` | Particulate matter < 10 µm | µg/m³ | complete |
| `carbon_monoxide` | CO | µg/m³ | complete |
| `carbon_dioxide` | CO2 | ppm | **only from 2024-10-26 (UTC)**; 47.5 % missing |
| `nitrogen_dioxide` | NO2 | µg/m³ | complete |
| `sulphur_dioxide` | SO2 | µg/m³ | complete |
| `ozone` | O3 | µg/m³ | complete |
| `dust` | Mineral (desert) dust | µg/m³ | complete; 0 in ~78 % of hours |
| `aerosol_optical_depth` | AOD at 550 nm | dimensionless | complete |
| `us_aqi` | US AQI (derived from the pollutants) | index | complete |

### Weather (11 variables)

| API name | Meaning | Raw unit | Unit after cleaning | Availability |
|---|---|---|---|---|
| `temperature_2m` | Air temperature at 2 m | °C | °C | complete |
| `relative_humidity_2m` | Relative humidity at 2 m | % | % | complete |
| `dew_point_2m` | Dew point at 2 m | °C | °C | complete |
| `precipitation` | Rain + showers in the preceding hour | mm | mm/h | complete |
| `surface_pressure` | Pressure at surface | hPa | hPa | complete |
| `cloud_cover` | Total cloud cover | % | % | complete |
| `wind_speed_10m` | Wind speed at 10 m | km/h | **m/s** | complete |
| `wind_direction_10m` | Wind direction at 10 m | ° | ° | complete (circular: excluded from means/correlations) |
| `wind_gusts_10m` | Gusts at 10 m | km/h | **m/s** | complete |
| `shortwave_radiation` | Solar radiation (preceding-hour mean) | W/m² | W/m² | complete |
| `boundary_layer_height` | Mixing-layer height | m | m | **missing 2024-01-01 to 2024-06-30**; 13 % |

Note vs. the proposal: the proposal lists PM10, PM2.5, CO, CO2 and dust. NO2, SO2, O3, AOD
and US AQI were added because they are free in the same call and useful for the correlation
heatmap. CO2 only covers about half of the period, so any CO2 chart must show its coverage.

## 5. Period

- Raw (UTC): 2022-12-31 00:00 to 2026-11-30 23:00, 34,344 hours per city.
- Analysis window (UTC+7): 2023-01-01 00:00 to 2026-11-30 23:00, 34,320 hours (1,430 days)
  per city. Nearly four years gives 3-4 repetitions of every season for the
  "what patterns repeat" question.

## 6. Provenance fields

Every row carries `aq_source`, `weather_source` and `data_type = "modelled"` so tooltips
can show the "modelled data" label required by the must-have features.
