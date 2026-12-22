import { errorResponse, fetchJson, jsonResponse } from '../lib/http';
import {
  buildWeatherData,
  pickGeocodingResult,
  type OpenMeteoForecast,
  type WeatherLocation,
} from '../lib/weather';
import type { PagesFunction } from '../lib/types';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const CACHE_HEADERS = { 'cache-control': 'public, max-age=600' };

function parseCoordinate(value: string | null, min: number, max: number): number | null {
  if (!value || !value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const city = (url.searchParams.get('city') ?? '').trim();
  const latParam = url.searchParams.get('lat');
  const lonParam = url.searchParams.get('lon');

  let location: WeatherLocation | null = null;

  if (latParam !== null || lonParam !== null) {
    const latitude = parseCoordinate(latParam, -90, 90);
    const longitude = parseCoordinate(lonParam, -180, 180);
    if (latitude === null || longitude === null) {
      return errorResponse(400, '经纬度参数无效，请提供合法的 lat / lon');
    }
    location = {
      name: (url.searchParams.get('name') ?? '').trim() || `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
      latitude,
      longitude,
    };
  } else if (city) {
    if (city.length > 60) {
      return errorResponse(400, '城市名称过长');
    }
    try {
      const geocodingUrl = new URL(GEOCODING_URL);
      geocodingUrl.searchParams.set('name', city);
      geocodingUrl.searchParams.set('count', '1');
      geocodingUrl.searchParams.set('language', 'zh');
      geocodingUrl.searchParams.set('format', 'json');
      const payload = await fetchJson<unknown>(geocodingUrl.toString(), { timeoutMs: 6000 });
      const result = pickGeocodingResult(payload);
      if (!result) {
        return errorResponse(404, '未找到该城市，请尝试输入更完整的中文或英文名称');
      }
      location = result;
    } catch {
      return errorResponse(502, '城市搜索服务暂时不可用，请稍后重试');
    }
  } else {
    return errorResponse(400, '请提供 city 或 lat / lon 参数');
  }

  try {
    const forecastUrl = new URL(FORECAST_URL);
    forecastUrl.searchParams.set('latitude', String(location.latitude));
    forecastUrl.searchParams.set('longitude', String(location.longitude));
    forecastUrl.searchParams.set(
      'current',
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m',
    );
    forecastUrl.searchParams.set(
      'hourly',
      'temperature_2m,weather_code,precipitation_probability',
    );
    forecastUrl.searchParams.set(
      'daily',
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    );
    forecastUrl.searchParams.set('timezone', 'auto');
    forecastUrl.searchParams.set('forecast_days', '8');
    const forecast = await fetchJson<OpenMeteoForecast>(forecastUrl.toString(), { timeoutMs: 7000 });
    const data = buildWeatherData(forecast, location, 'open-meteo');
    return jsonResponse({ ok: true, ...data }, { headers: CACHE_HEADERS });
  } catch {
    return errorResponse(502, '天气服务暂时不可用，请稍后重试');
  }
};
