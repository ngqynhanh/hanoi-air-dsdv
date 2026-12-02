const CONFIG = {
  DATA_DIR: 'data/dashboard/',
  FILES: { daily: 'daily.csv', hourDow: 'hour_dow_pm25.csv', corr: 'correlations.csv' },
  COLS: {
    daily: { city: 'city', date: 'date', mean: 'pm2_5_mean', n: 'pm2_5_n_obs' },
    hourDow: { city: 'city', dow: 'day_of_week', hour: 'hour', mean: 'mean_pm2_5', n: 'n_obs', year: 'year' },
    corr: { city: 'city', level: 'level', x: 'var_x', y: 'var_y', r: 'r', n: 'n' }
  },
  GEO_URL: 'front/assets/vn-provinces-34.geojson', 
  PROVENANCE: 'Modelled data (Open-Meteo / CAMS), not station readings',
  WHO: 15, // WHO 24-hour guideline for PM2.5, µg/m³
  CITIES: [
    { name: 'Hanoi', ma: 1, lat: 21.0285, lon: 105.8542 },
    { name: 'Hai Phong', ma: 4, lat: 20.8449, lon: 106.6881 },
    { name: 'Ho Chi Minh City', ma: 79, lat: 10.8231, lon: 106.6297 },
    { name: 'Da Nang', ma: 21, lat: 16.0544, lon: 108.2022 }
  ],
  COMPARE: ['Hanoi', 'Ho Chi Minh City', 'Da Nang', 'Hai Phong'], // switched on by default
  ALL_VARS: [
    ['PM2.5', 'pm2_5', 'air'], ['PM10', 'pm10', 'air'], ['Carbon monoxide', 'carbon_monoxide', 'air'], ['Carbon dioxide', 'carbon_dioxide', 'air'],
    ['Nitrogen dioxide', 'nitrogen_dioxide', 'air'], ['Sulphur dioxide', 'sulphur_dioxide', 'air'], ['Ozone', 'ozone', 'air'], ['Dust', 'dust', 'air'],
    ['Aerosol depth', 'aerosol_optical_depth', 'air'], ['US AQI', 'us_aqi', 'air'],
    ['Temperature', 'temperature_2m', 'weather'], ['Humidity', 'relative_humidity_2m', 'weather'], ['Dew point', 'dew_point_2m', 'weather'],
    ['Rain', 'precipitation', 'weather'], ['Air pressure', 'surface_pressure', 'weather'], ['Cloud cover', 'cloud_cover', 'weather'],
    ['Wind speed', 'wind_speed_10m', 'weather'], ['Wind gusts', 'wind_gusts_10m', 'weather'], ['Sunlight', 'shortwave_radiation', 'weather'],
    ['Mixing height', 'boundary_layer_height', 'weather']
  ],
  // variables shown in the correlation heatmap grid (short labels)
  GRID: [['PM2.5', 'pm2_5'], ['PM10', 'pm10'], ['CO', 'carbon_monoxide'], ['CO₂', 'carbon_dioxide'], ['NO₂', 'nitrogen_dioxide'], ['SO₂', 'sulphur_dioxide'], ['Ozone', 'ozone'],
    ['Dust', 'dust'], ['Temp.', 'temperature_2m'], ['Humidity', 'relative_humidity_2m'], ['Wind', 'wind_speed_10m'], ['Mix height', 'boundary_layer_height'], ['Rain', 'precipitation']]
};
