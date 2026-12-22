/**
 * WP-11 天气纯逻辑（可脱离 Cloudflare 运行时单测）：
 * - WMO 天气码 → 中文描述 / 图标语义
 * - Open-Meteo Forecast 响应 → 前端统一 WeatherData 结构
 */

export type WeatherIconKey =
  | 'sun'
  | 'moon'
  | 'cloud-sun'
  | 'cloud'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunder'
  | 'unknown';

export interface WmoInfo {
  label: string;
  icon: WeatherIconKey;
}

const WMO_LABELS: Readonly<Record<number, string>> = {
  0: '晴朗',
  1: '大部晴朗',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '冻雾',
  51: '小毛毛雨',
  53: '毛毛雨',
  55: '强毛毛雨',
  56: '冻毛毛雨',
  57: '强冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '雪粒',
  80: '阵雨',
  81: '中阵雨',
  82: '强阵雨',
  85: '阵雪',
  86: '强阵雪',
  95: '雷阵雨',
  96: '雷阵雨伴小冰雹',
  99: '雷阵雨伴大冰雹',
};

export function describeWmo(code: number): WmoInfo {
  const label = WMO_LABELS[code] ?? '未知天气';
  if (code === 0) return { label, icon: 'sun' };
  if (code === 1) return { label, icon: 'sun' };
  if (code === 2) return { label, icon: 'cloud-sun' };
  if (code === 3) return { label, icon: 'cloud' };
  if (code === 45 || code === 48) return { label, icon: 'fog' };
  if (code >= 51 && code <= 57) return { label, icon: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label, icon: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label, icon: 'snow' };
  if (code >= 95 && code <= 99) return { label, icon: 'thunder' };
  return { label, icon: 'unknown' };
}

export interface GeocodingResult {
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface WeatherLocation {
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface WeatherCurrent {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  windSpeed: number;
  weatherCode: number;
  isDay: boolean;
}

export interface WeatherHour {
  time: string;
  temperature: number;
  weatherCode: number;
  precipitationProbability: number;
}

export interface WeatherDay {
  date: string;
  weatherCode: number;
  max: number;
  min: number;
  precipitationProbability: number;
}

export interface WeatherData {
  location: WeatherLocation;
  current: WeatherCurrent;
  hourly: WeatherHour[];
  daily: WeatherDay[];
  updatedAt: string;
  source: string;
  units: {
    temperature: string;
    windSpeed: string;
  };
}

export interface OpenMeteoForecast {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
    is_day?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    weather_code?: number[];
    precipitation_probability?: number[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
  };
  current_units?: { temperature_2m?: string; wind_speed_10m?: string };
}

function finiteOr(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * 将 Open-Meteo Forecast 原始响应整理为统一结构。
 * 以当前小时为起点截取未来 24 小时，并保留 7 天日预报。
 */
export function buildWeatherData(
  forecast: OpenMeteoForecast,
  location: WeatherLocation,
  source = 'open-meteo',
): WeatherData {
  const rawCurrent = forecast.current ?? {};
  const rawHourly = forecast.hourly ?? {};
  const rawDaily = forecast.daily ?? {};
  const currentTime = rawCurrent.time ?? new Date().toISOString().slice(0, 16);

  const hourlyTimes = rawHourly.time ?? [];
  const hourlyTemps = rawHourly.temperature_2m ?? [];
  const hourlyCodes = rawHourly.weather_code ?? [];
  const hourlyPrecip = rawHourly.precipitation_probability ?? [];

  const currentHour = currentTime.slice(0, 13);
  let startIndex = hourlyTimes.findIndex((time) => time.slice(0, 13) === currentHour);
  if (startIndex < 0) startIndex = 0;

  const hourly: WeatherHour[] = hourlyTimes
    .slice(startIndex, startIndex + 24)
    .map((time, offset) => {
      const index = startIndex + offset;
      return {
        time,
        temperature: finiteOr(hourlyTemps[index]),
        weatherCode: finiteOr(hourlyCodes[index]),
        precipitationProbability: finiteOr(hourlyPrecip[index]),
      };
    });

  const dailyTimes = rawDaily.time ?? [];
  const dailyCodes = rawDaily.weather_code ?? [];
  const dailyMax = rawDaily.temperature_2m_max ?? [];
  const dailyMin = rawDaily.temperature_2m_min ?? [];
  const dailyPrecip = rawDaily.precipitation_probability_max ?? [];

  const daily: WeatherDay[] = dailyTimes.slice(0, 7).map((date, index) => ({
    date,
    weatherCode: finiteOr(dailyCodes[index]),
    max: finiteOr(dailyMax[index]),
    min: finiteOr(dailyMin[index]),
    precipitationProbability: finiteOr(dailyPrecip[index]),
  }));

  return {
    location: {
      ...location,
      timezone: location.timezone ?? forecast.timezone,
    },
    current: {
      time: currentTime,
      temperature: finiteOr(rawCurrent.temperature_2m),
      apparentTemperature: finiteOr(rawCurrent.apparent_temperature),
      humidity: finiteOr(rawCurrent.relative_humidity_2m),
      windSpeed: finiteOr(rawCurrent.wind_speed_10m),
      weatherCode: finiteOr(rawCurrent.weather_code),
      isDay: rawCurrent.is_day !== 0,
    },
    hourly,
    daily,
    updatedAt: new Date().toISOString(),
    source,
    units: {
      temperature: forecast.current_units?.temperature_2m ?? '°C',
      windSpeed: forecast.current_units?.wind_speed_10m ?? 'km/h',
    },
  };
}

/** 从 Open-Meteo Geocoding 响应中取第一条有效结果。 */
export function pickGeocodingResult(payload: unknown): GeocodingResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const results = (payload as { results?: unknown }).results;
  if (!Array.isArray(results) || results.length === 0) return null;
  const first = results[0] as Record<string, unknown>;
  if (!first || typeof first !== 'object') return null;
  const latitude = finiteOr(first.latitude, Number.NaN);
  const longitude = finiteOr(first.longitude, Number.NaN);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return {
    name: typeof first.name === 'string' ? first.name : '未知地点',
    country: typeof first.country === 'string' ? first.country : undefined,
    admin1: typeof first.admin1 === 'string' ? first.admin1 : undefined,
    latitude,
    longitude,
    timezone: typeof first.timezone === 'string' ? first.timezone : undefined,
  };
}
