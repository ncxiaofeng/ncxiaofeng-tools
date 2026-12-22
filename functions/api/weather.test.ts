import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EventContext } from '../lib/types';
import { onRequestGet } from './weather';

function context(url: string): EventContext {
  return {
    request: new Request(url),
    env: {},
    params: {},
    waitUntil: () => {},
    next: async () => new Response('ok'),
    data: {},
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const FORECAST = {
  timezone: 'Asia/Shanghai',
  current: {
    time: '2026-12-22T10:15',
    temperature_2m: 12.3,
    apparent_temperature: 10.1,
    relative_humidity_2m: 65,
    wind_speed_10m: 7.4,
    weather_code: 3,
    is_day: 1,
  },
  hourly: {
    time: Array.from({ length: 48 }, (_, index) => {
      const day = 22 + Math.floor(index / 24);
      return `2026-12-${day}T${String(index % 24).padStart(2, '0')}:00`;
    }),
    temperature_2m: Array.from({ length: 48 }, (_, index) => index),
    weather_code: Array.from({ length: 48 }, () => 3),
    precipitation_probability: Array.from({ length: 48 }, () => 20),
  },
  daily: {
    time: Array.from({ length: 8 }, (_, index) => `2026-12-${22 + index}`),
    weather_code: Array.from({ length: 8 }, () => 3),
    temperature_2m_max: Array.from({ length: 8 }, () => 15),
    temperature_2m_min: Array.from({ length: 8 }, () => 5),
    precipitation_probability_max: Array.from({ length: 8 }, () => 30),
  },
  current_units: { temperature_2m: '°C', wind_speed_10m: 'km/h' },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/weather', () => {
  it('城市搜索：调用中文 Geocoding 与 Forecast，返回标准化天气与 600s 缓存', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('geocoding-api.open-meteo.com')) {
        expect(url).toContain('language=zh');
        return jsonResponse({
          results: [{ name: '南昌', admin1: '江西省', country: '中国', latitude: 28.68, longitude: 115.89 }],
        });
      }
      if (url.includes('api.open-meteo.com/v1/forecast')) {
        expect(url).toContain('timezone=auto');
        expect(url).toContain('weather_code');
        return jsonResponse(FORECAST);
      }
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(context('https://tools.example/api/weather?city=%E5%8D%97%E6%98%8C'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=600');
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ ok: true, source: 'open-meteo' });
    expect((body.location as Record<string, unknown>).name).toBe('南昌');
    expect((body.current as Record<string, unknown>).temperature).toBe(12.3);
    expect(body.hourly).toHaveLength(24);
    expect(body.daily).toHaveLength(7);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('支持 lat / lon 直查且不调用 Geocoding', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('geocoding-api.open-meteo.com')) {
        throw new Error('不应调用 Geocoding');
      }
      return jsonResponse(FORECAST);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(context('https://tools.example/api/weather?lat=28.68&lon=115.89'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect((body.location as Record<string, unknown>).name).toContain('28.68');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('缺少参数 / 非法经纬度返回 400', async () => {
    expect((await onRequestGet(context('https://tools.example/api/weather'))).status).toBe(400);
    expect(
      (await onRequestGet(context('https://tools.example/api/weather?lat=999&lon=0'))).status,
    ).toBe(400);
    expect(
      (await onRequestGet(context('https://tools.example/api/weather?lat=abc&lon=0'))).status,
    ).toBe(400);
  });

  it('城市无结果返回 404，上游异常返回 502', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ results: [] })),
    );
    expect(
      (await onRequestGet(context('https://tools.example/api/weather?city=Nowhere'))).status,
    ).toBe(404);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('upstream down', { status: 500 })),
    );
    const failed = await onRequestGet(context('https://tools.example/api/weather?city=北京'));
    expect(failed.status).toBe(502);
    expect(((await failed.json()) as Record<string, unknown>).ok).toBe(false);
  });
});
