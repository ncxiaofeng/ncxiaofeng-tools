import { describe, expect, it } from 'vitest';
import { convert, findUnit, UNIT_CATEGORIES, type UnitCategory } from './units';

function u(category: UnitCategory, id: string) {
  const unit = findUnit(category, id);
  if (!unit) throw new Error(`未找到单位 ${category}/${id}`);
  return unit;
}

describe('unit-converter 单位换算引擎', () => {
  it('注册了 8 个类别且每类至少含 2 个单位', () => {
    expect(UNIT_CATEGORIES).toHaveLength(8);
    expect(UNIT_CATEGORIES.map((category) => category.id)).toEqual([
      'length', 'area', 'volume', 'mass', 'temperature', 'speed', 'data', 'time',
    ]);
    for (const category of UNIT_CATEGORIES) {
      expect(category.units.length).toBeGreaterThanOrEqual(2);
      expect(new Set(category.units.map((unit) => unit.id)).size).toBe(category.units.length);
    }
  });

  it('长度：1 km = 1000 m，1 英里 = 1609.344 m', () => {
    expect(convert(1, u('length', 'km'), u('length', 'm'), 'length')).toBe(1000);
    expect(convert(1, u('length', 'mi'), u('length', 'm'), 'length')).toBeCloseTo(1609.344, 9);
    expect(convert(123.456, u('length', 'km'), u('length', 'm'), 'length')).toBeCloseTo(123456, 6);
  });

  it('面积：1 亩 ≈ 666.6667 m²', () => {
    expect(convert(1, u('area', 'mu'), u('area', 'm2'), 'area')).toBeCloseTo(666.6667, 4);
    expect(convert(1, u('area', 'ha'), u('area', 'm2'), 'area')).toBe(10000);
  });

  it('质量：1 斤 = 0.5 kg，1 吨 = 1000 kg', () => {
    expect(convert(1, u('mass', 'jin'), u('mass', 'kg'), 'mass')).toBe(0.5);
    expect(convert(1, u('mass', 't'), u('mass', 'kg'), 'mass')).toBe(1000);
  });

  it('温度：100°C = 212°F，0°C = 273.15K，-40°C = -40°F', () => {
    const C = u('temperature', 'C');
    const F = u('temperature', 'F');
    const K = u('temperature', 'K');
    expect(convert(100, C, F, 'temperature')).toBeCloseTo(212, 9);
    expect(convert(0, C, K, 'temperature')).toBeCloseTo(273.15, 9);
    expect(convert(-40, C, F, 'temperature')).toBeCloseTo(-40, 9);
    expect(convert(-40, F, C, 'temperature')).toBeCloseTo(-40, 9);
    expect(convert(273.15, K, C, 'temperature')).toBeCloseTo(0, 9);
    expect(convert(32, F, K, 'temperature')).toBeCloseTo(273.15, 9);
  });

  it('数据：1 GiB = 1024 MiB，1 GB = 1000 MB，且 1 GiB ≠ 1 GB', () => {
    expect(convert(1, u('data', 'GiB'), u('data', 'MiB'), 'data')).toBe(1024);
    expect(convert(1, u('data', 'GB'), u('data', 'MB'), 'data')).toBe(1000);
    expect(convert(1, u('data', 'GiB'), u('data', 'GB'), 'data')).toBeCloseTo(1.073741824, 9);
    expect(convert(1, u('data', 'GiB'), u('data', 'GB'), 'data')).not.toBe(1);
    expect(convert(1, u('data', 'TiB'), u('data', 'GiB'), 'data')).toBe(1024);
    expect(convert(8, u('data', 'bit'), u('data', 'B'), 'data')).toBe(1);
  });

  it('时间：1 h = 3600 s，1 周 = 7 天，1 月 ≈ 30 天', () => {
    expect(convert(1, u('time', 'h'), u('time', 's'), 'time')).toBe(3600);
    expect(convert(1, u('time', 'week'), u('time', 'd'), 'time')).toBe(7);
    expect(convert(1, u('time', 'month'), u('time', 'd'), 'time')).toBe(30);
    expect(convert(1, u('time', 'year'), u('time', 'd'), 'time')).toBe(365);
  });

  it('体积与速度：1 m³ = 1000 L，1 km/h = 1/3.6 m/s', () => {
    expect(convert(1, u('volume', 'm3'), u('volume', 'L'), 'volume')).toBe(1000);
    expect(convert(1, u('volume', 'gal'), u('volume', 'L'), 'volume')).toBeCloseTo(3.785411784, 9);
    expect(convert(36, u('speed', 'kmh'), u('speed', 'mps'), 'speed')).toBeCloseTo(10, 9);
    expect(convert(1, u('speed', 'knot'), u('speed', 'mps'), 'speed')).toBeCloseTo(1852 / 3600, 9);
  });

  it('跨类别换算抛出错误', () => {
    expect(() => convert(1, u('length', 'm'), u('mass', 'kg'), 'length')).toThrow('单位不属于同一类别');
    expect(() => convert(1, u('mass', 'kg'), u('length', 'm'), 'mass')).toThrow('单位不属于同一类别');
  });

  it('findUnit 对未知单位返回 undefined', () => {
    expect(findUnit('length', 'km')).toBeDefined();
    expect(findUnit('length', '不存在')).toBeUndefined();
    expect(findUnit('length', 'kg')).toBeUndefined();
  });

  it('往返换算保持精度', () => {
    const value = 12345.6789;
    const back = convert(
      convert(value, u('length', 'km'), u('length', 'in'), 'length'),
      u('length', 'in'),
      u('length', 'km'),
      'length',
    );
    expect(back).toBeCloseTo(value, 8);
  });
});
