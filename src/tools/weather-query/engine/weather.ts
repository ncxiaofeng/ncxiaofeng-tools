/**
 * WP-11 天气工具纯逻辑：
 * - WMO 天气码 → 中文描述 / 图标语义
 * - Open-Meteo 原始响应 → 统一 WeatherData
 * - `/api/weather` 不可用时直连 Open-Meteo 的兜底抓取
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
  if (code === 0 || code === 1) return { label, icon: 'sun' };
  if (code === 2) return { label, icon: 'cloud-sun' };
  if (code === 3) return { label, icon: 'cloud' };
  if (code === 45 || code === 48) return { label, icon: 'fog' };
  if (code >= 51 && code <= 57) return { label, icon: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label, icon: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label, icon: 'snow' };
  if (code >= 95 && code <= 99) return { label, icon: 'thunder' };
  return { label, icon: 'unknown' };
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

/** 将 Open-Meteo Forecast 整理成统一结构：当前实况 + 未来 24 小时 + 7 天日预报。 */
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
    location: { ...location, timezone: location.timezone ?? forecast.timezone },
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

/** 从 Geocoding 响应中取第一条有效结果。 */
export function pickGeocodingResult(payload: unknown): WeatherLocation | null {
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

export function normalizeWeatherPayload(payload: unknown): WeatherData | null {
  if (!payload || typeof payload !== 'object') return null;
  const data = payload as Partial<WeatherData>;
  if (!data.location || !data.current) return null;
  if (!Array.isArray(data.hourly) || !Array.isArray(data.daily)) return null;
  return {
    location: data.location,
    current: data.current,
    hourly: data.hourly,
    daily: data.daily,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    source: typeof data.source === 'string' ? data.source : 'open-meteo',
    units: {
      temperature: data.units?.temperature ?? '°C',
      windSpeed: data.units?.windSpeed ?? 'km/h',
    },
  };
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`请求失败（HTTP ${response.status}）`);
  return await response.json();
}

/** 直连 Open-Meteo（浏览器 CORS 友好），用于本地 vite dev 或边缘接口不可用时的兜底。 */
export async function fetchDirectWeather(
  city: string,
  fetcher: typeof fetch = fetch,
): Promise<WeatherData> {
  const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
  geoUrl.searchParams.set('name', city);
  geoUrl.searchParams.set('count', '1');
  geoUrl.searchParams.set('language', 'zh');
  geoUrl.searchParams.set('format', 'json');
  const geoPayload = await readJson(await fetcher(geoUrl.toString()));
  const location = pickGeocodingResult(geoPayload);
  if (!location) throw new Error('未找到该城市，请尝试输入更完整的中文或英文名称');

  const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
  forecastUrl.searchParams.set('latitude', String(location.latitude));
  forecastUrl.searchParams.set('longitude', String(location.longitude));
  forecastUrl.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m',
  );
  forecastUrl.searchParams.set('hourly', 'temperature_2m,weather_code,precipitation_probability');
  forecastUrl.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  );
  forecastUrl.searchParams.set('timezone', 'auto');
  forecastUrl.searchParams.set('forecast_days', '8');
  const forecast = (await readJson(await fetcher(forecastUrl.toString()))) as OpenMeteoForecast;
  return buildWeatherData(forecast, location, 'open-meteo-direct');
}

export interface WeatherFetchResult {
  data: WeatherData;
  origin: 'edge' | 'direct';
}

/**
 * 优先走同源 `/api/weather`，失败（本地 vite dev 404 / HTML / 网络错误）时
 * 自动回退直连 Open-Meteo。
 */
export async function fetchWeatherForCity(
  city: string,
  fetcher: typeof fetch = fetch,
): Promise<WeatherFetchResult> {
  try {
    const response = await fetcher(`/api/weather?city=${encodeURIComponent(city)}`);
    if (response.ok) {
      const payload = await response.json();
      const data = normalizeWeatherPayload(payload);
      if (data) return { data, origin: 'edge' };
    }
  } catch {
    // 边缘接口不可用，走浏览器直连兜底。
  }
  const data = await fetchDirectWeather(city, fetcher);
  return { data, origin: 'direct' };
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/** 逐小时标签：`HH:mm`。 */
export function formatHourLabel(time: string): string {
  return time.length >= 16 ? time.slice(11, 16) : time;
}

/** 日预报标签：今天 / 明天 / 周X。 */
export function formatDayLabel(date: string, index: number): string {
  if (index === 0) return '今天';
  if (index === 1) return '明天';
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return WEEKDAYS[parsed.getDay()] ?? date;
}

/** 简短日期：`MM/DD`。 */
export function formatDateShort(date: string): string {
  return date.length >= 10 ? date.slice(5, 10).replace('-', '/') : date;
}

/** 本地时间 `HH:mm`，用于展示更新时间。 */
export function formatClock(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function roundTemperature(value: number): number {
  return Number.isFinite(value) ? Math.round(value) : 0;
}
