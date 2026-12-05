"""Shared configuration for the AirLens data pipeline (Week 1-2 data tasks)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
CLEAN_DIR = ROOT / "data" / "clean"
PROCESSED_DIR = ROOT / "data" / "processed"
DOCS_DIR = ROOT / "docs"

# City centre coordinates (WGS84). Keys are the standardized city names used
# everywhere downstream; "aliases" lists spellings that are mapped onto them.
CITIES = {
    "Hanoi": {"lat": 21.0285, "lon": 105.8542,
              "aliases": ["Ha Noi", "Hà Nội", "hanoi", "HN"]},
    "Ho Chi Minh City": {"lat": 10.8231, "lon": 106.6297,
                         "aliases": ["HCMC", "Ho Chi Minh", "Hồ Chí Minh", "TP.HCM", "Saigon"]},
    "Da Nang": {"lat": 16.0544, "lon": 108.2022,
                "aliases": ["Danang", "Đà Nẵng", "DN"]},
    "Hai Phong": {"lat": 20.8449, "lon": 106.6881,
                  "aliases": ["Haiphong", "Hải Phòng", "HP"]},
    "Can Tho": {"lat": 10.0452, "lon": 105.7469,  # Ninh Kieu centre
                "aliases": ["Cantho", "Cần Thơ", "CT"]},
    "Hue": {"lat": 16.4637, "lon": 107.5909,  # Hue citadel / city centre
            "aliases": ["Huế", "Thua Thien Hue", "Thừa Thiên Huế"]},
    "Dong Nai": {"lat": 10.9574, "lon": 106.8427,  # Bien Hoa, provincial centre city
                 "aliases": ["Đồng Nai", "Bien Hoa", "Biên Hòa"]},
    "Quang Ninh": {"lat": 20.9517, "lon": 107.0800,  # Ha Long (Hon Gai)
                   "aliases": ["Quảng Ninh", "Ha Long", "Hạ Long"]},
    "Bac Ninh": {"lat": 21.1861, "lon": 106.0763,  # Bac Ninh city centre
                 "aliases": ["Bắc Ninh"]},
}

# Date each place became a centrally-run city, where it falls inside the study
# period. For documentation only: data is collected for the whole period
# regardless, because the air above a place does not depend on its status.
CITY_STATUS_SINCE = {
    "Dong Nai": "2026-04-30",
    "Quang Ninh": "2026-09-01",
    "Bac Ninh": "2026-09-20",
}

# ---- Province-wide averaging -------------------------------------------------
# Each city's series is the area-weighted mean over its whole province (post-2025
# boundaries), not a single point. 01_collect_data.py lays a SAMPLE_STEP_DEG
# lattice over the province polygon, probes the air-quality API to find which
# lattice points share a CAMS model cell (~0.4 deg), fetches one representative
# point per cell (air quality + weather) and weights it by its number of
# lattice points. The lat/lon in CITIES above stay as the map-marker position.
GEOJSON = ROOT / "front" / "assets" / "vn-provinces-34.geojson"
PROVINCE_CODE = {  # "Ma" field in the GeoJSON
    "Hanoi": 1, "Ho Chi Minh City": 79, "Da Nang": 21, "Hai Phong": 4,
    "Can Tho": 33, "Hue": 20, "Dong Nai": 28, "Quang Ninh": 3, "Bac Ninh": 2,
}
SAMPLE_STEP_DEG = 0.2
WEATHER_STEP_DEG = 0.4  # weather is spatially smoother: one point per 2x2 block of the lattice
PROBE_DATES = ("2025-01-01", "2025-01-07")  # short window used to detect shared cells
POINTS_DIR = RAW_DIR / "points"  # per-cell cache (git-ignored), lets a fetch resume
MAX_WEIGHT_PER_HOUR = 4000  # Open-Meteo free tier allows 5,000 weighted calls/hour

# The APIs are queried in UTC (GMT). We fetch one extra day at the start so
# that, after converting to UTC+7, the analysis window is made of complete
# local days: 2023-01-01 00:00 .. 2026-11-30 23:00 (Asia/Ho_Chi_Minh).
FETCH_START_UTC = "2022-12-31"
FETCH_END_UTC = "2026-11-30"
LOCAL_TZ = "Asia/Ho_Chi_Minh"
LOCAL_START = "2023-01-01 00:00"
LOCAL_END = "2026-11-30 23:00"

AQ_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality"
WEATHER_ENDPOINT = "https://archive-api.open-meteo.com/v1/archive"

AQ_VARS = [
    "pm2_5", "pm10", "carbon_monoxide", "carbon_dioxide", "nitrogen_dioxide",
    "sulphur_dioxide", "ozone", "dust", "aerosol_optical_depth", "us_aqi",
]
WEATHER_VARS = [
    "temperature_2m", "relative_humidity_2m", "dew_point_2m", "precipitation",
    "surface_pressure", "cloud_cover", "wind_speed_10m", "wind_direction_10m",
    "wind_gusts_10m", "shortwave_radiation", "boundary_layer_height",
]

AQ_SOURCE = "open-meteo-air-quality/CAMS-global"
WEATHER_SOURCE = "open-meteo-archive/reanalysis-best-match"
DATA_TYPE = "modelled"  # both sources are model/reanalysis output, not station measurements

# Units after cleaning (wind is converted from km/h to m/s in 03_clean_merge.py).
UNITS = {
    "pm2_5": "µg/m³", "pm10": "µg/m³", "carbon_monoxide": "µg/m³",
    "carbon_dioxide": "ppm", "nitrogen_dioxide": "µg/m³",
    "sulphur_dioxide": "µg/m³", "ozone": "µg/m³", "dust": "µg/m³",
    "aerosol_optical_depth": "dimensionless", "us_aqi": "US AQI index",
    "temperature_2m": "°C", "relative_humidity_2m": "%", "dew_point_2m": "°C",
    "precipitation": "mm/h", "surface_pressure": "hPa", "cloud_cover": "%",
    "wind_speed_10m": "m/s", "wind_direction_10m": "° (from north)",
    "wind_gusts_10m": "m/s", "shortwave_radiation": "W/m²",
    "boundary_layer_height": "m",
}

# Physically valid ranges; values outside are flagged invalid and set to NaN.
VALID_RANGES = {
    "pm2_5": (0, 2000), "pm10": (0, 5000), "carbon_monoxide": (0, 100000),
    "carbon_dioxide": (300, 1000), "nitrogen_dioxide": (0, 2000),
    "sulphur_dioxide": (0, 5000), "ozone": (0, 1000), "dust": (0, 10000),
    "aerosol_optical_depth": (0, 10), "us_aqi": (0, 1000),
    "temperature_2m": (-10, 50), "relative_humidity_2m": (0, 100),
    "dew_point_2m": (-30, 40), "precipitation": (0, 300),
    "surface_pressure": (800, 1100), "cloud_cover": (0, 100),
    "wind_speed_10m": (0, 100), "wind_direction_10m": (0, 360),
    "wind_gusts_10m": (0, 120), "shortwave_radiation": (0, 1500),
    "boundary_layer_height": (0, 10000),
}

# Pollutants whose unusually high values are flagged for review (never removed).
OUTLIER_VARS = ["pm2_5", "pm10", "carbon_monoxide", "nitrogen_dioxide",
                "sulphur_dioxide", "ozone", "dust"]

WHO_PM25_24H = 15.0  # µg/m³, WHO 2021 24-hour guideline
