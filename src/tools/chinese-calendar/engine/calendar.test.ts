import { describe, expect, it } from 'vitest';
import {
  getCalendarInfo,
  getChineseZodiac,
  getGanzhiYear,
  getLunarInfo,
  getSolarTermAround,
  getSolarTerms,
  getZodiacSign,
} from './calendar';
import {
  PLATE_CODES,
  POPULAR_PLATES,
  PROVINCES,
  lookupPlate,
  normalizePlateInput,
  searchPlates,
} from './plates';

describe('chinese-calendar 车牌归属地', () => {
  it('覆盖中国大陆 31 个省级行政区且车牌代码无重复', () => {
    expect(PROVINCES).toHaveLength(31);
    expect(new Set(PROVINCES.map((province) => province.abbreviation)).size).toBe(31);
    expect(PLATE_CODES.length).toBeGreaterThan(300);
    expect(new Set(PLATE_CODES.map((entry) => entry.code)).size).toBe(PLATE_CODES.length);
    for (const province of PROVINCES) {
      expect(province.name.length).toBeGreaterThan(1);
      expect(province.abbreviation).toMatch(/^[\u4e00-\u9fff]$/);
      expect(province.codes.length).toBeGreaterThan(0);
    }
  });

  it('赣A / 粤B / 京A / 苏E 等示例能即时返回归属地', () => {
    expect(lookupPlate('赣A')).toMatchObject({ province: '江西省', city: '南昌市' });
    expect(lookupPlate('粤B')).toMatchObject({ province: '广东省', city: '深圳市' });
    expect(lookupPlate('京A')).toMatchObject({ province: '北京市', city: '北京市' });
    expect(lookupPlate('苏E')).toMatchObject({ province: '江苏省', city: '苏州市' });
    expect(lookupPlate('川A')).toMatchObject({ province: '四川省', city: '成都市' });
    expect(lookupPlate('浙A')).toMatchObject({ province: '浙江省', city: '杭州市' });
  });

  it('兼容大小写、空格与完整车牌输入', () => {
    expect(normalizePlateInput('赣 a ')).toBe('赣A');
    expect(lookupPlate('粤b12345')).toMatchObject({ city: '深圳市' });
    expect(lookupPlate('赣 A 9 9 9')).toMatchObject({ province: '江西省' });
    expect(lookupPlate('')).toBeUndefined();
    expect(lookupPlate('不存在')).toBeUndefined();
    expect(POPULAR_PLATES).toContain('赣A');
  });

  it('支持按省市名称与代码即时检索', () => {
    expect(searchPlates('南昌').map((entry) => entry.code)).toContain('赣A');
    expect(searchPlates('深圳').map((entry) => entry.code)).toEqual(['粤B']);
    expect(searchPlates('赣').every((entry) => entry.abbr === '赣')).toBe(true);
    expect(searchPlates('').length).toBe(PLATE_CODES.length);
    expect(searchPlates('不可能存在的地名')).toEqual([]);
    expect(searchPlates('赣A')[0]?.code).toBe('赣A');
  });
});

describe('chinese-calendar 星座、生肖与干支', () => {
  it('十二星座边界日期准确', () => {
    expect(getZodiacSign(1, 19).name).toBe('摩羯座');
    expect(getZodiacSign(1, 20).name).toBe('水瓶座');
    expect(getZodiacSign(2, 18).name).toBe('水瓶座');
    expect(getZodiacSign(2, 19).name).toBe('双鱼座');
    expect(getZodiacSign(3, 20).name).toBe('双鱼座');
    expect(getZodiacSign(3, 21).name).toBe('白羊座');
    expect(getZodiacSign(6, 21).name).toBe('双子座');
    expect(getZodiacSign(6, 22).name).toBe('巨蟹座');
    expect(getZodiacSign(9, 23).name).toBe('天秤座');
    expect(getZodiacSign(11, 23).name).toBe('射手座');
    expect(getZodiacSign(12, 21).name).toBe('射手座');
    expect(getZodiacSign(12, 22).name).toBe('摩羯座');
    expect(getZodiacSign(12, 31).name).toBe('摩羯座');
    expect(() => getZodiacSign(13, 1)).toThrow();
  });

  it('生肖与干支以农历年份（春节）为界', () => {
    expect(getChineseZodiac(2024)).toBe('龙');
    expect(getChineseZodiac(2023)).toBe('兔');
    expect(getChineseZodiac(1984)).toBe('鼠');
    expect(getGanzhiYear(1984)).toBe('甲子');
    expect(getGanzhiYear(2024)).toBe('甲辰');
    expect(getGanzhiYear(2023)).toBe('癸卯');
    const beforeCny = getLunarInfo(new Date(2024, 1, 9));
    const afterCny = getLunarInfo(new Date(2024, 1, 10));
    expect(beforeCny.lunarYear).toBe(2023);
    expect(beforeCny.yearName).toBe('癸卯');
    expect(afterCny.lunarYear).toBe(2024);
    expect(afterCny.yearName).toBe('甲辰');
    expect(afterCny.monthName).toContain('正月');
    expect(afterCny.lunarDay).toBe(1);
  });
});

describe('chinese-calendar 二十四节气与综合速查', () => {
  it('2024 年已知节气日期正确', () => {
    const terms = getSolarTerms(2024);
    expect(terms).toHaveLength(24);
    const byName = new Map(terms.map((term) => [term.name, term.date]));
    expect(byName.get('立春')).toBe('2024-02-04');
    expect(byName.get('春分')).toBe('2024-03-20');
    expect(byName.get('夏至')).toBe('2024-06-21');
    expect(byName.get('秋分')).toBe('2024-09-22');
    expect(byName.get('冬至')).toBe('2024-12-21');
    expect(byName.get('大寒')).toBe('2024-01-20');
    expect(() => getSolarTerms(1899)).toThrow();
    expect(() => getSolarTerms(2101)).toThrow();
  });

  it('给定日期返回当前与下一节气，跨年时自动取邻年节气', () => {
    expect(getSolarTermAround(new Date(2024, 11, 22)).current.name).toBe('冬至');
    expect(getSolarTermAround(new Date(2024, 11, 22)).next.name).toBe('小寒');
    expect(getSolarTermAround(new Date(2024, 0, 1)).current.name).toBe('冬至');
    expect(getSolarTermAround(new Date(2024, 0, 1)).next.name).toBe('小寒');
  });

  it('综合速查返回星座、农历、生肖、干支与节气', () => {
    const info = getCalendarInfo(new Date(2024, 1, 10));
    expect(info.date).toBe('2024-02-10');
    expect(info.weekday).toBe('星期六');
    expect(info.zodiacSign.name).toBe('水瓶座');
    expect(info.lunar.yearName).toBe('甲辰');
    expect(info.zodiac).toBe('龙');
    expect(info.ganzhi).toBe('甲辰');
    expect(info.currentSolarTerm.name).toBe('立春');
    expect(info.nextSolarTerm.name).toBe('雨水');
    expect(() => getCalendarInfo(new Date('not-a-date'))).toThrow();
  });
});
