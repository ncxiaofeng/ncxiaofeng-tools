import { describe, expect, it } from 'vitest';
import {
  buildWeatherData,
  describeWmo,
  pickGeocodingResult,
  type OpenMeteoForecast,
} from './weather';

describe('WMO 天气码映射', () => {
  it('常见天气码映射为中文描述与图标语义', () => {
    expect(describeWmo(0)).toEqual({ label: '晴朗', icon: 'sun' });
    expect(describeWmo(2)).toEqual({ label: '多云', icon: 'cloud-sun' });
    expect(describeWmo(3)).toEqual({ label: '阴', icon: 'cloud' });
    expect(describeWmo(45)).toEqual({ label: '雾', icon: 'fog' });
    expect(describeWmo(53)).toEqual({ label: '毛毛雨', icon: 'drizzle' });
    expect(describeWmo(61)).toEqual({ label: '小雨', icon: 'rain' });
    expect(describeWmo(82)).toEqual({ label: '强阵雨', icon: 'rain' });
    expect(describeWmo(73)).toEqual({ label: '中雪', icon: 'snow' });
    expect(describeWmo(95)).toEqual({ label: '雷阵雨', icon: 'thunder' });
    expect(describeWmo(99)).toEqual({ label: '雷阵雨伴大冰雹', icon: 'thunder' });
  });

  it('未知天气码安全回退', () => {
    expect(describeWmo(123)).toEqual({ label: '未知天气', icon: 'unknown' });
    expect(describeWmo(-1)).toEqual({ label: '未知天气', icon: 'unknown' });
  });
});

function hourlyTimes(): string[] {
  return Array.from({ length: 72 }, (_, index) => {
    const day = 22 + Math.floor(index / 24);
    const hour = index % 24;
    return `2026-12-${day}T${String(hour).padStart(2, '0')}:00`;
  });
}

const FORECAST: OpenMeteoForecast = {
  timezone: 'Asia/Shanghai',
  current: {
    time: '2026-12-22T10:15',
    temperature_2m: 18.4,
    apparent_temperature: 17.1,
    relative_humidity_2m: 63,
    wind_speed_10m: 8.5,
    weather_code: 2,
    is_day: 1,
  },
  hourly: {
    time: hourlyTimes(),
    temperature_2m: Array.from({ length: 72 }, (_, index) => 10 + index),
    weather_code: Array.from({ length: 72 }, () => 61),
    precipitation_probability: Array.from({ length: 72 }, (_, index) => index % 100),
  },
  daily: {
    time: Array.from({ length: 8 }, (_, index) => `2026-12-${22 + index}`),
    weather_code: Array.from({ length: 8 }, (_, index) => index),
    temperature_2m_max: Array.from({ length: 8 }, (_, index) => 20 + index),
    temperature_2m_min: Array.from({ length: 8 }, (_, index) => 8 + index),
    precipitation_probability_max: Array.from({ length: 8 }, (_, index) => index * 10),
  },
  current_units: { temperature_2m: '°C', wind_speed_10m: 'km/h' },
};

describe('天气数据格式化', () => {
  const location = {
    name: '南昌',
    admin1: '江西省',
    country: '中国',
    latitude: 28.68,
    longitude: 115.89,
  };

  it('从当前整点起截取未来 24 小时，并保留 7 天日预报', () => {
    const data = buildWeatherData(FORECAST, location);
    expect(data.location).toMatchObject({ name: '南昌', timezone: 'Asia/Shanghai' });
    expect(data.current).toMatchObject({
      temperature: 18.4,
      apparentTemperature: 17.1,
      humidity: 63,
      windSpeed: 8.5,
      weatherCode: 2,
      isDay: true,
    });
    expect(data.daily).toHaveLength(7);
    expect(data.daily[0]).toMatchObject({
      date: '2026-12-22',
      weatherCode: 0,
      max: 20,
      min: 8,
    });
    expect(data.hourly).toHaveLength(24);
    expect(data.hourly[0]).toMatchObject({
      time: '2026-12-22T10:00',
      temperature: 20,
      weatherCode: 61,
      precipitationProbability: 10,
    });
    expect(data.hourly[23]?.time).toBe('2026-12-23T09:00');
    expect(data.units).toEqual({ temperature: '°C', windSpeed: 'km/h' });
    expect(data.updatedAt).toBeTruthy();
  });

  it('缺省当前时间时也能安全生成数据', () => {
    const data = buildWeatherData(
      { hourly: FORECAST.hourly, daily: FORECAST.daily },
      location,
      'test',
    );
    expect(data.current.temperature).toBe(0);
    expect(data.hourly).toHaveLength(24);
    expect(data.daily).toHaveLength(7);
    expect(data.source).toBe('test');
  });
});

describe('Geocoding 结果提取', () => {
  it('取第一条有效结果并忽略缺失字段', () => {
    const result = pickGeocodingResult({
      results: [
        {
          name: '南昌',
          country: '中国',
          admin1: '江西省',
          latitude: 28.68,
          longitude: 115.89,
          timezone: 'Asia/Shanghai',
        },
        { name: '不该被选中', latitude: 1, longitude: 2 },
      ],
    });
    expect(result).toEqual({
      name: '南昌',
      country: '中国',
      admin1: '江西省',
      latitude: 28.68,
      longitude: 115.89,
      timezone: 'Asia/Shanghai',
    });
  });

  it('空结果 / 缺经纬度返回 null', () => {
    expect(pickGeocodingResult({})).toBeNull();
    expect(pickGeocodingResult({ results: [] })).toBeNull();
    expect(pickGeocodingResult({ results: [{ name: '无坐标' }] })).toBeNull();
    expect(pickGeocodingResult(null)).toBeNull();
  });
});
