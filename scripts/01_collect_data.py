"""Week 1 - Collect province-averaged hourly air-quality and weather data from Open-Meteo.

Each city's series is the area-weighted mean over its whole province:
  1. lay a SAMPLE_STEP_DEG lattice over the province polygon (front/assets GeoJSON)
  2. probe the air-quality API for a short window and group lattice points whose
     series are identical (= same CAMS model cell, ~0.4 deg)
  3. fetch the full period once per cell (air quality + weather) at the point
     nearest the cell's centre; cached in data/raw/points/ so a run can resume
  4. average the cells, weighting each by its number of lattice points
Weather is smoother in space, so it uses one point per WEATHER_STEP_DEG block (2x2 lattice
points), weighted by the number of lattice points in the block.

Output (data/raw/):
  air_quality_<city>.csv, weather_<city>.csv   province means, time in GMT (UTC+0)
  sample_points.csv                            every lattice point, its cell and weight
  collection_metadata.json                     endpoints, units, cells, retrieval time
Run:  python scripts/01_collect_data.py   (re-run to resume after a rate-limit stop)
"""

import json
import math
import time
from datetime import UTC, datetime

import config as C
import numpy as np
import pandas as pd
import requests
from matplotlib.path import Path as MplPath


class RateLimited(RuntimeError):
    """Raised when the API keeps refusing calls; cached cells are kept."""


# --------------------------------------------------------------------------- #
# HTTP
# --------------------------------------------------------------------------- #
_used = {"weight": 0.0, "since": time.monotonic()}


def call_weight(n_loc: int, start: str, end: str, n_vars: int) -> float:
    """Open-Meteo counts >2 weeks or >10 variables per location as several calls."""
    days = (pd.Timestamp(end) - pd.Timestamp(start)).days + 1
    return n_loc * max(1.0, days / 14) * max(1.0, n_vars / 10)


def throttle(weight: float):
    """Keep the hourly weighted-call rate under C.MAX_WEIGHT_PER_HOUR."""
    _used["weight"] += weight
    elapsed = time.monotonic() - _used["since"]
    ahead = _used["weight"] / (C.MAX_WEIGHT_PER_HOUR / 3600) - elapsed
    if ahead > 0:
        time.sleep(ahead)


def fetch(endpoint: str, lats, lons, start: str, end: str, variables: list) -> list:
    """One request for several locations; returns one payload per location."""
    params = {
        "latitude": ",".join(f"{x:.4f}" for x in lats),
        "longitude": ",".join(f"{x:.4f}" for x in lons),
        "start_date": start,
        "end_date": end,
        "hourly": ",".join(variables),
        "timezone": "GMT",
    }
    waits = [15, 30, 60, 300, 900, 1800]
    for attempt, wait in enumerate(waits, 1):
        try:
            r = requests.get(endpoint, params=params, timeout=300)
            if r.status_code == 200:
                data = r.json()
                data = data if isinstance(data, list) else [data]
                if len(data) != len(lats) or any("hourly" not in d for d in data):
                    raise RuntimeError(f"Malformed API payload: {str(data)[:200]}")
                throttle(call_weight(len(lats), start, end, len(variables)))
                return data
            reason = f"HTTP {r.status_code}: {r.text[:200]}"
            if 400 <= r.status_code < 500 and r.status_code != 429:
                raise RuntimeError(f"Non-retryable client error: {reason} ({endpoint})")
            if r.status_code == 429 and "daily" in r.text.lower():
                raise RateLimited(f"Daily API limit reached: {reason}")
        except requests.RequestException as exc:
            reason = str(exc)
        print(f"    attempt {attempt} failed ({reason}); retrying in {wait}s")
        time.sleep(wait)
    raise RateLimited(f"Request kept failing: {endpoint} {start}..{end}")


def year_chunks(start: str, end: str):
    """Split [start, end] into calendar-year pieces to keep each request small."""
    s, e = pd.Timestamp(start), pd.Timestamp(end)
    for year in range(s.year, e.year + 1):
        a = max(s, pd.Timestamp(year=year, month=1, day=1))
        b = min(e, pd.Timestamp(year=year, month=12, day=31))
        yield a.strftime("%Y-%m-%d"), b.strftime("%Y-%m-%d")


def batches(seq, size):
    for i in range(0, len(seq), size):
        yield seq[i : i + size]


# --------------------------------------------------------------------------- #
# 1. Lattice points inside each province
# --------------------------------------------------------------------------- #
def province_paths(code: int) -> list:
    gj = json.loads(C.GEOJSON.read_text(encoding="utf-8"))
    feat = next(f for f in gj["features"] if int(f["properties"]["Ma"]) == code)
    geom = feat["geometry"]
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    # (outer ring, [holes]) per polygon
    return [(MplPath(np.asarray(p[0])), [MplPath(np.asarray(h)) for h in p[1:]]) for p in polys]


def lattice_points(city: str) -> pd.DataFrame:
    paths = province_paths(C.PROVINCE_CODE[city])
    step = C.SAMPLE_STEP_DEG
    verts = np.vstack([outer.vertices for outer, _ in paths])
    lon0, lat0 = verts.min(axis=0)
    lon1, lat1 = verts.max(axis=0)
    lons = np.arange(math.floor(lon0 / step) * step, lon1 + step, step)
    lats = np.arange(math.floor(lat0 / step) * step, lat1 + step, step)
    grid = np.array([(x, y) for y in lats for x in lons])
    inside = np.zeros(len(grid), bool)
    for outer, holes in paths:
        hit = outer.contains_points(grid)
        for h in holes:
            hit &= ~h.contains_points(grid)
        inside |= hit
    pts = grid[inside]
    if len(pts) == 0:  # province smaller than one lattice cell
        info = C.CITIES[city]
        pts = np.array([[info["lon"], info["lat"]]])
    return pd.DataFrame({"city": city, "lat": pts[:, 1].round(4), "lon": pts[:, 0].round(4)})


# --------------------------------------------------------------------------- #
# 2. Probe: which lattice points share a CAMS cell
# --------------------------------------------------------------------------- #
def assign_cells(points: pd.DataFrame) -> pd.DataFrame:
    probe_vars = ["pm2_5", "ozone", "carbon_monoxide"]
    sigs = []
    rows = points.to_dict("records")
    for chunk in batches(rows, 25):
        data = fetch(C.AQ_ENDPOINT, [r["lat"] for r in chunk], [r["lon"] for r in chunk],
                     *C.PROBE_DATES, probe_vars)
        for d in data:
            sigs.append(hash(tuple(tuple(d["hourly"][v]) for v in probe_vars)))
    points = points.copy()
    points["signature"] = sigs
    # cell id is per city: a model cell crossing a border counts for both provinces
    points["cell"] = points.groupby("city")["signature"].transform(
        lambda s: pd.factorize(s)[0])
    out = []
    for (city, cell), g in points.groupby(["city", "cell"]):
        clat, clon = g["lat"].mean(), g["lon"].mean()
        rep = ((g["lat"] - clat) ** 2 + (g["lon"] - clon) ** 2).idxmin()
        g = g.assign(weight=len(g), is_rep=g.index == rep)
        out.append(g)
    return pd.concat(out).drop(columns="signature").reset_index(drop=True)


def weather_reps(points: pd.DataFrame) -> pd.DataFrame:
    """One weather point per WEATHER_STEP_DEG block of the lattice, weighted by block size.

    The representative is an air-quality representative point inside the block (nearest
    the block centre), so its weather cache is keyed by that point's cell id."""
    k = round(C.WEATHER_STEP_DEG / C.SAMPLE_STEP_DEG)
    p = points.copy()
    p["block"] = list(zip((p["lat"] / C.SAMPLE_STEP_DEG).round().astype(int) // k,
                          (p["lon"] / C.SAMPLE_STEP_DEG).round().astype(int) // k))
    out = []
    for (city, _), g in p.groupby(["city", "block"]):
        cand = g[g["is_rep"]] if g["is_rep"].any() else g
        clat, clon = g["lat"].mean(), g["lon"].mean()
        rep = cand.loc[((cand["lat"] - clat) ** 2 + (cand["lon"] - clon) ** 2).idxmin()]
        out.append({"city": city, "lat": rep["lat"], "lon": rep["lon"],
                    "cell": int(rep["cell"]), "weight": len(g)})
    return pd.DataFrame(out)


# --------------------------------------------------------------------------- #
# 3. Fetch one representative point per cell (cached)
# --------------------------------------------------------------------------- #
def cache_path(kind: str, city: str, cell: int):
    return C.POINTS_DIR / f"{kind}_{city.lower().replace(' ', '_')}_cell{cell:02d}.csv.gz"


def fetch_cells(kind: str, endpoint: str, variables: list, reps: pd.DataFrame, meta: dict):
    todo = [r for r in reps.to_dict("records") if not cache_path(kind, r["city"], r["cell"]).exists()]
    print(f"  {kind}: {len(reps) - len(todo)} cells cached, {len(todo)} to fetch")
    for chunk in batches(todo, 8):
        frames = {i: [] for i in range(len(chunk))}
        for start, end in year_chunks(C.FETCH_START_UTC, C.FETCH_END_UTC):
            data = fetch(endpoint, [r["lat"] for r in chunk], [r["lon"] for r in chunk],
                         start, end, variables)
            for i, d in enumerate(data):
                frames[i].append(pd.DataFrame(d["hourly"]))
                meta[kind]["units"] = d["hourly_units"]
                chunk[i]["grid"] = {"latitude": d["latitude"], "longitude": d["longitude"],
                                    "elevation_m": d.get("elevation")}
        for i, r in enumerate(chunk):
            df = pd.concat(frames[i], ignore_index=True)
            df.to_csv(cache_path(kind, r["city"], r["cell"]), index=False, compression="gzip")
            print(f"    [ok] {kind:<11} {r['city']:<17} cell {r['cell']:>2} "
                  f"({r['lat']}, {r['lon']}) weight {r['weight']}")


# --------------------------------------------------------------------------- #
# 4. Province mean
# --------------------------------------------------------------------------- #
def weighted_mean(frames: list, weights: list, variables: list) -> pd.DataFrame:
    t = frames[0]["time"]
    for f in frames[1:]:
        assert f["time"].equals(t), "cells returned different timestamps"
    w = np.asarray(weights, float)[:, None]
    out = pd.DataFrame({"time": t})
    for v in variables:
        x = np.stack([f[v].to_numpy(float) for f in frames])
        if v == "wind_direction_10m":  # circular: average unit vectors
            ok = ~np.isnan(x)
            rad = np.deg2rad(np.where(ok, x, 0))
            u = (np.sin(rad) * w * ok).sum(0)
            vv = (np.cos(rad) * w * ok).sum(0)
            ang = (np.rad2deg(np.arctan2(u, vv)) + 360) % 360
            out[v] = np.where(ok.any(0), np.round(ang), np.nan)
            continue
        ok = ~np.isnan(x)
        wsum = (w * ok).sum(0)
        val = np.where(wsum > 0, np.nansum(x * w, axis=0) / np.where(wsum > 0, wsum, 1), np.nan)
        out[v] = np.round(val, 0 if v == "us_aqi" else 2)
    return out


def build_city_files(kind: str, variables: list, source: str, reps: pd.DataFrame, meta: dict):
    for city in C.CITIES:
        r = reps[reps["city"] == city].sort_values("cell")
        frames = [pd.read_csv(cache_path(kind, city, c)) for c in r["cell"]]
        df = weighted_mean(frames, r["weight"].tolist(), variables)
        df.insert(0, "city", city)
        df.insert(1, "latitude", C.CITIES[city]["lat"])
        df.insert(2, "longitude", C.CITIES[city]["lon"])
        df["n_cells"] = len(r)
        df["source"] = source
        df["data_type"] = C.DATA_TYPE
        df["spatial"] = "province area-weighted mean"
        out = C.RAW_DIR / f"{kind}_{city.lower().replace(' ', '_')}.csv"
        df.to_csv(out, index=False, encoding="utf-8")
        print(f"  [ok] {kind:<11} {city:<17} {len(df):>6} rows, {len(r)} cells -> {out.name}")
        meta[kind]["cities"][city] = {
            "marker": {"latitude": C.CITIES[city]["lat"], "longitude": C.CITIES[city]["lon"]},
            "province_code": C.PROVINCE_CODE[city],
            "cells": [{"cell": int(x.cell), "latitude": x.lat, "longitude": x.lon,
                       "weight": int(x.weight)} for x in r.itertuples()],
            "lattice_points": int(r["weight"].sum()),
            "rows": len(df),
            "file": out.name,
        }


def main():
    C.RAW_DIR.mkdir(parents=True, exist_ok=True)
    C.POINTS_DIR.mkdir(parents=True, exist_ok=True)
    pts_file = C.RAW_DIR / "sample_points.csv"

    if pts_file.exists() and set(pd.read_csv(pts_file)["city"]) == set(C.CITIES):
        points = pd.read_csv(pts_file)
        print(f"Using existing {pts_file.name} ({len(points)} lattice points)")
    else:
        print("Laying lattice points over each province...")
        points = pd.concat([lattice_points(c) for c in C.CITIES], ignore_index=True)
        print(f"  {len(points)} points; probing air-quality cells...")
        points = assign_cells(points)
        points.to_csv(pts_file, index=False)
    reps = points[points["is_rep"]].reset_index(drop=True)
    wreps = weather_reps(points)
    summary = reps.groupby("city").agg(aq_cells=("cell", "size"), points=("weight", "sum"))
    summary["weather_points"] = wreps.groupby("city").size()
    print(summary.reindex(list(C.CITIES)).to_string())

    meta = {
        "retrieved_at_utc": datetime.now(UTC).isoformat(timespec="seconds"),
        "period_utc": [C.FETCH_START_UTC, C.FETCH_END_UTC],
        "timezone_of_raw_timestamps": "GMT (UTC+0)",
        "spatial_method": (f"Area-weighted mean over the province: {C.SAMPLE_STEP_DEG} deg "
                           "lattice inside the post-2025 boundary, one representative point "
                           "per CAMS air-quality cell, weight = lattice points in that cell; "
                           f"weather uses one point per {C.WEATHER_STEP_DEG} deg block, "
                           "weight = lattice points in that block"),
        "air_quality": {"endpoint": C.AQ_ENDPOINT, "source": C.AQ_SOURCE,
                        "data_type": C.DATA_TYPE, "variables": C.AQ_VARS,
                        "units": {}, "cities": {}},
        "weather": {"endpoint": C.WEATHER_ENDPOINT, "source": C.WEATHER_SOURCE,
                    "data_type": C.DATA_TYPE, "variables": C.WEATHER_VARS,
                    "units": {}, "cities": {}},
    }
    est = sum(call_weight(n, a, b, len(v))
              for n, v in ((len(reps), C.AQ_VARS), (len(wreps), C.WEATHER_VARS))
              for a, b in year_chunks(C.FETCH_START_UTC, C.FETCH_END_UTC))
    print(f"Full fetch is about {est:,.0f} weighted API calls if nothing is cached "
          f"(throttled to {C.MAX_WEIGHT_PER_HOUR:,}/hour).")
    try:
        print("Collecting air-quality data...")
        fetch_cells("air_quality", C.AQ_ENDPOINT, C.AQ_VARS, reps, meta)
        print("Collecting historical weather data...")
        fetch_cells("weather", C.WEATHER_ENDPOINT, C.WEATHER_VARS, wreps, meta)
    except RateLimited as exc:
        print(f"\nStopped: {exc}\nCached cells are kept in {C.POINTS_DIR}; run the script "
              "again later to continue.")
        raise SystemExit(2)

    print("Averaging cells into province series...")
    build_city_files("air_quality", C.AQ_VARS, C.AQ_SOURCE, reps, meta)
    build_city_files("weather", C.WEATHER_VARS, C.WEATHER_SOURCE, wreps, meta)
    with open(C.RAW_DIR / "collection_metadata.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print("Done. Metadata written to collection_metadata.json")


if __name__ == "__main__":
    main()
