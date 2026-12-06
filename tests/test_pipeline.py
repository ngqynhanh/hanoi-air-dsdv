"""Automated sanity and contract tests for the AirLens data pipeline outputs."""

import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import config as C

DASH = ROOT / "data" / "dashboard"
PROC = ROOT / "data" / "processed"
CLEAN = ROOT / "data" / "clean"


def test_dashboard_files_exist_and_nonempty():
    expected = [
        "city_summary.csv",
        "correlations.csv",
        "daily.csv",
        "hour_dow_pm25.csv",
        "hour_month_pm25.csv",
        "monthly_pm25.csv",
    ]
    for name in expected:
        p = DASH / name
        assert p.exists(), f"Missing dashboard export: {name}"
        assert p.stat().st_size > 0, f"Empty dashboard export: {name}"


def test_daily_schema_and_cities():
    df = pd.read_csv(DASH / "daily.csv")
    required_cols = {
        "city",
        "date",
        "pm2_5_mean",
        "pm2_5_max",
        "pm2_5_n_obs",
        "temperature_2m",
        "relative_humidity_2m",
        "wind_speed_10m",
        "boundary_layer_height",
        "precipitation",
    }
    assert required_cols.issubset(df.columns)
    assert set(df["city"].unique()) == set(C.CITIES.keys())
    assert df["date"].min() == "2023-01-01"
    assert df["date"].max() == "2026-11-30"
    assert (df["pm2_5_mean"] >= 0).all()
    assert (df["pm2_5_n_obs"] <= 24).all()


def test_precipitation_is_daily_total_not_hourly_mean():
    daily_stats = pd.read_csv(PROC / "daily_stats.csv")
    rain = daily_stats[daily_stats["variable"] == "precipitation"]
    assert "total" in rain.columns
    assert rain["total"].notna().any()

    # Check a rainy day on Da Nang (2023-01-02): total should equal exported daily precipitation
    dn_dash = pd.read_csv(DASH / "daily.csv")
    row_dash = dn_dash[
        (dn_dash["city"] == "Da Nang") & (dn_dash["date"] == "2023-01-02")
    ].iloc[0]
    row_proc = rain[(rain["city"] == "Da Nang") & (rain["date"] == "2023-01-02")].iloc[
        0
    ]
    assert abs(row_dash["precipitation"] - row_proc["total"]) < 0.02


def test_hour_heatmaps_include_year():
    hd = pd.read_csv(DASH / "hour_dow_pm25.csv")
    assert {"city", "year", "day_of_week", "hour", "mean_pm2_5", "n_obs"}.issubset(
        hd.columns
    )
    assert set(hd["year"].unique()) == {2023, 2024, 2025, 2026}

    hm = pd.read_csv(DASH / "hour_month_pm25.csv")
    assert {"city", "year", "month", "hour", "mean_pm2_5", "n_obs"}.issubset(hm.columns)
    assert set(hm["month"].unique()) == set(range(1, 13))


def test_correlations_include_pearson_and_spearman():
    corr = pd.read_csv(DASH / "correlations.csv")
    assert {"city", "level", "method", "var_x", "var_y", "r", "n"}.issubset(
        corr.columns
    )
    assert set(corr["method"].unique()) == {"pearson", "spearman"}
    assert set(corr["level"].unique()) == {"hourly", "daily_mean"}
    assert "wind_direction_10m" not in set(corr["var_x"]).union(set(corr["var_y"]))


def test_merged_hourly_completeness_flags_when_present():
    merged_path = CLEAN / "merged_hourly.csv"
    if not merged_path.exists():
        return
    sample = pd.read_csv(
        merged_path,
        usecols=["city", "datetime_local", "has_air_quality", "has_weather", "pm2_5"],
    )
    hours = len(pd.date_range(C.LOCAL_START, C.LOCAL_END, freq="h"))
    assert len(sample) == len(C.CITIES) * hours
    assert sample["datetime_local"].str.endswith("+07:00").all()
    assert sample["has_air_quality"].dtype == bool
    assert sample["has_weather"].dtype == bool
