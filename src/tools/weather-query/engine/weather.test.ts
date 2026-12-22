import { describe, expect, it, vi } from 'vitest';
import {
  buildWeatherData,
  describeWmo,
  fetchWeatherForCity,
  formatDateShort,
  formatDayLabel,
  formatHourLabel,
  pickGeocodingResult,
  type OpenMeteoForecast,
} from './weather';

describe('前端 WMO 映射', () => {
  it('常见天气码与未知码', () => {
    expect(describeWmo(0)).toEqual({ label: '晴朗', icon: 'sun' });
    expect(describeWmo(1)).toEqual({ label: '大部晴朗', icon: 'sun' });
    expect(describeWmo(2)).toEqual({ label: '多云', icon: 'cloud-sun' });
    expect(describeWmo(48)).toEqual({ label: '冻雾', icon: 'fog' });
    expect(describeWmo(57)).toEqual({ label: '强冻毛毛雨', icon: 'drizzle' });
    expect(describeWmo(67)).toEqual({ label: '强冻雨', icon: 'rain' });
    expect(describeWmo(86)).toEqual({ label: '强阵雪', icon: 'snow' });
    expect(describeWmo(96)).toEqual({ label: '雷阵雨伴小冰雹', icon: 'thunder' });
    expect(describeWmo(404)).toEqual({ label: '未知天气', icon: 'unknown' });
  });
});

const FORECAST: OpenMeteoForecast = {
  timezone: 'Asia/Shanghai',
  current: {
    time: '2026-12-22T10:15',
    temperature_2m: 12.6,
    apparent_temperature: 11.2,
    relative_humidity_2m: 71,
    wind_speed_10m: 6.4,
    weather_code: 61,
    is_day: 1,
  },
  hourly: {
    time: Array.from({ length: 48 }, (_, index) => {
      const day = 22 + Math.floor(index / 24);
      const hour = index % 24;
      return `2026-12-${day}T${String(hour).padStart(2, '0')}:00`;
    }),
    temperature_2m: Array.from({ length: 48 }, (_, index) => index),
    weather_code: Array.from({ length: 48 }, () => 3),
    precipitation_probability: Array.from({ length: 48 }, (_, index) => index % 100),
  },
  daily: {
    time: Array.from({ length: 8 }, (_, index) => `2026-12-${22 + index}`),
    weather_code: Array.from({ length: 8 }, () => 1),
    temperature_2m_max: Array.from({ length: 8 }, () => 15),
    temperature_2m_min: Array.from({ length: 8 }, () => 5),
    precipitation_probability_max: Array.from({ length: 8 }, () => 30),
  },
  current_units: { temperature_2m: '°C', wind_speed_10m: 'km/h' },
};

const LOCATION = {
  name: '杭州',
  admin1: '浙江省',
  country: '中国',
  latitude: 30.27,
  longitude: 120.15,
};

describe('天气数据格式化', () => {
  it('从当前整点截取 24 小时并保留 7 天', () => {
    const data = buildWeatherData(FORECAST, LOCATION);
    expect(data.location.timezone).toBe('Asia/Shanghai');
    expect(data.current.temperature).toBe(12.6);
    expect(data.current.isDay).toBe(true);
    expect(data.hourly).toHaveLength(24);
    expect(data.hourly[0]?.time).toBe('2026-12-22T10:00');
    expect(data.hourly[0]?.temperature).toBe(10);
    expect(data.hourly[23]?.time).toBe('2026-12-23T09:00');
    expect(data.daily).toHaveLength(7);
    expect(data.daily[0]).toMatchObject({ date: '2026-12-22', max: 15, min: 5 });
  });

  it('is_day=0 时识别为夜间', () => {
    const data = buildWeatherData(
      { ...FORECAST, current: { ...FORECAST.current, is_day: 0 } },
      LOCATION,
    );
    expect(data.current.isDay).toBe(false);
  });
});

describe('展示格式化', () => {
  it('小时 / 日期标签与短日期', () => {
    expect(formatHourLabel('2026-12-22T09:00')).toBe('09:00');
    expect(formatDayLabel('2026-12-22', 0)).toBe('今天');
    expect(formatDayLabel('2026-12-23', 1)).toBe('明天');
    const weekday = formatDayLabel('2026-12-24', 2);
    expect(weekday).toMatch(/^周[日一二三四五六]$/);
    expect(formatDateShort('2026-12-22')).toBe('12/22');
  });
});

describe('Geocoding 与接口回退', () => {
  it('提取城市结果', () => {
    expect(
      pickGeocodingResult({
        results: [{ name: '东京', country: '日本', latitude: 35.68, longitude: 139.69 }],
      }),
    ).toMatchObject({ name: '东京', country: '日本', latitude: 35.68 });
    expect(pickGeocodingResult({ results: [] })).toBeNull();
  });

  it('边缘接口不可用时回退直连 Open-Meteo', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/weather')) {
        return new Response('<html>not api</html>', { status: 200 });
      }
      if (url.includes('geocoding-api.open-meteo.com')) {
        return new Response(
          JSON.stringify({ results: [{ name: '南昌', country: '中国', latitude: 28.68, longitude: 115.89 }] }),
          { status: 200 },
        );
      }
      if (url.includes('api.open-meteo.com')) {
        return new Response(JSON.stringify(FORECAST), { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as unknown as typeof fetch;

    const result = await fetchWeatherForCity('南昌', fetcher);
    expect(result.origin).toBe('direct');
    expect(result.data.location.name).toBe('南昌');
    expect(result.data.source).toBe('open-meteo-direct');
    expect(result.data.hourly).toHaveLength(24);
    expect(result.data.daily).toHaveLength(7);
  });

  it('边缘接口可用时优先使用 /api/weather', async () => {
    const edgePayload = {
      ok: true,
      location: { name: '上海', latitude: 31.23, longitude: 121.47 },
      current: {
        time: '2026-12-22T10:15',
        temperature: 9,
        apparentTemperature: 7,
        humidity: 60,
        windSpeed: 5,
        weatherCode: 3,
        isDay: true,
      },
      hourly: [{ time: '2026-12-22T10:00', temperature: 9, weatherCode: 3, precipitationProbability: 0 }],
      daily: [
        { date: '2026-12-22', weatherCode: 3, max: 11, min: 4, precipitationProbability: 10 },
      ],
      updatedAt: '2026-12-22T02:00:00.000Z',
      source: 'open-meteo',
      units: { temperature: '°C', windSpeed: 'km/h' },
    };
    const fetcher = vi.fn(async () => new Response(JSON.stringify(edgePayload), { status: 200 })) as unknown as typeof fetch;
    const result = await fetchWeatherForCity('上海', fetcher);
    expect(result.origin).toBe('edge');
    expect(result.data.location.name).toBe('上海');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
