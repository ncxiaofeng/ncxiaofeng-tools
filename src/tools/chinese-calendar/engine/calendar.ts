/**
 * 公历日期速查：西方星座、中国生肖、干支纪年与二十四节气。
 * 农历年份优先使用浏览器内置 Intl 中国农历日历（完全离线、无需网络），
 * 在不支持时退回 2020–2035 年春节日期表与近似判断。
 */

export interface ZodiacSign {
  id: string;
  name: string;
  en: string;
  symbol: string;
}

export interface LunarInfo {
  lunarYear: number;
  /** 农历月名，如 正月 / 腊月 / 闰二月 */
  monthName: string;
  lunarMonth: number;
  lunarDay: number;
  isLeapMonth: boolean;
  /** 如 甲辰 */
  yearName: string;
}

export interface SolarTerm {
  index: number;
  name: string;
  /** 北京时间日期 YYYY-MM-DD */
  date: string;
  month: number;
  day: number;
}

export interface CalendarInfo {
  /** 公历日期 YYYY-MM-DD */
  date: string;
  weekday: string;
  lunar: LunarInfo;
  zodiacSign: ZodiacSign;
  zodiac: string;
  /** 干支纪年，如 甲辰 */
  ganzhi: string;
  currentSolarTerm: SolarTerm;
  nextSolarTerm: SolarTerm;
}

const ZODIAC_SIGNS: readonly (ZodiacSign & { endMonth: number; endDay: number })[] = [
  { id: 'capricorn', name: '摩羯座', en: 'Capricorn', symbol: '♑', endMonth: 1, endDay: 19 },
  { id: 'aquarius', name: '水瓶座', en: 'Aquarius', symbol: '♒', endMonth: 2, endDay: 18 },
  { id: 'pisces', name: '双鱼座', en: 'Pisces', symbol: '♓', endMonth: 3, endDay: 20 },
  { id: 'aries', name: '白羊座', en: 'Aries', symbol: '♈', endMonth: 4, endDay: 19 },
  { id: 'taurus', name: '金牛座', en: 'Taurus', symbol: '♉', endMonth: 5, endDay: 20 },
  { id: 'gemini', name: '双子座', en: 'Gemini', symbol: '♊', endMonth: 6, endDay: 21 },
  { id: 'cancer', name: '巨蟹座', en: 'Cancer', symbol: '♋', endMonth: 7, endDay: 22 },
  { id: 'leo', name: '狮子座', en: 'Leo', symbol: '♌', endMonth: 8, endDay: 22 },
  { id: 'virgo', name: '处女座', en: 'Virgo', symbol: '♍', endMonth: 9, endDay: 22 },
  { id: 'libra', name: '天秤座', en: 'Libra', symbol: '♎', endMonth: 10, endDay: 23 },
  { id: 'scorpio', name: '天蝎座', en: 'Scorpio', symbol: '♏', endMonth: 11, endDay: 22 },
  { id: 'sagittarius', name: '射手座', en: 'Sagittarius', symbol: '♐', endMonth: 12, endDay: 21 },
  { id: 'capricorn', name: '摩羯座', en: 'Capricorn', symbol: '♑', endMonth: 12, endDay: 31 },
];

export const ZODIAC_SIGN_LIST: readonly ZodiacSign[] = ZODIAC_SIGNS.filter(
  (sign, index, list) => list.findIndex((item) => item.id === sign.id) === index,
);

const ZODIAC_ANIMALS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'] as const;
const ZODIAC_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;
const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const;

/** 与十二生肖对应的英文名（仅展示用途）。 */
export const ZODIAC_EN = [
  'Rat',
  'Ox',
  'Tiger',
  'Rabbit',
  'Dragon',
  'Snake',
  'Horse',
  'Goat',
  'Monkey',
  'Rooster',
  'Dog',
  'Pig',
] as const;

export function getZodiacSign(month: number, day: number): ZodiacSign {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`月份必须在 1–12 之间，收到 ${month}`);
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new RangeError(`日期必须在 1–31 之间，收到 ${day}`);
  }
  const matched = ZODIAC_SIGNS.find(
    (sign) => month < sign.endMonth || (month === sign.endMonth && day <= sign.endDay),
  );
  const sign = matched ?? ZODIAC_SIGNS[0]!;
  return { id: sign.id, name: sign.name, en: sign.en, symbol: sign.symbol };
}

const positiveModulo = (value: number, modulo: number): number => ((value % modulo) + modulo) % modulo;
const pad2 = (value: number): string => String(value).padStart(2, '0');

/** 由农历年份（以正月初一为界）计算生肖。 */
export function getChineseZodiac(lunarYear: number): string {
  if (!Number.isInteger(lunarYear)) throw new RangeError('农历年份必须为整数');
  return ZODIAC_ANIMALS[positiveModulo(lunarYear - 4, 12)]!;
}

export function getChineseZodiacEn(lunarYear: number): string {
  return ZODIAC_EN[positiveModulo(lunarYear - 4, 12)]!;
}

/** 由农历年份计算干支纪年，如 1984 → 甲子、2024 → 甲辰。 */
export function getGanzhiYear(lunarYear: number): string {
  if (!Number.isInteger(lunarYear)) throw new RangeError('农历年份必须为整数');
  const index = positiveModulo(lunarYear - 4, 60);
  return `${HEAVENLY_STEMS[index % 10]}${ZODIAC_BRANCHES[index % 12]}`;
}

const LUNAR_MONTH_NUMBER: Readonly<Record<string, number>> = {
  正月: 1,
  一月: 1,
  二月: 2,
  三月: 3,
  四月: 4,
  五月: 5,
  六月: 6,
  七月: 7,
  八月: 8,
  九月: 9,
  十月: 10,
  十一月: 11,
  冬月: 11,
  十二月: 12,
  腊月: 12,
};

const CHINESE_NEW_YEAR_FALLBACK: Readonly<Record<number, string>> = {
  2020: '01-25',
  2021: '02-12',
  2022: '02-01',
  2023: '01-22',
  2024: '02-10',
  2025: '01-29',
  2026: '02-17',
  2027: '02-06',
  2028: '01-26',
  2029: '02-13',
  2030: '02-03',
  2031: '01-23',
  2032: '02-11',
  2033: '01-31',
  2034: '02-19',
  2035: '02-08',
};

let lunarFormatter: Intl.DateTimeFormat | null | undefined;

function getLunarFormatter(): Intl.DateTimeFormat | null {
  if (lunarFormatter !== undefined) return lunarFormatter;
  try {
    lunarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'Asia/Shanghai',
    });
    // 老环境可能不识别中国农历，提前探测一次。
    lunarFormatter.formatToParts(new Date(Date.UTC(2024, 1, 10, 4)));
  } catch {
    lunarFormatter = null;
  }
  return lunarFormatter;
}

function fallbackLunarYear(year: number, month: number, day: number): number {
  const cny = CHINESE_NEW_YEAR_FALLBACK[year];
  const isoDate = `${year}-${pad2(month)}-${pad2(day)}`;
  if (cny) return isoDate < `${year}-${cny}` ? year - 1 : year;
  return month === 1 && day < 21 ? year - 1 : year;
}

/** 读取公历日期对应的农历年份、月日与干支年名。 */
export function getLunarInfo(date: Date): LunarInfo {
  if (Number.isNaN(date.getTime())) throw new RangeError('无效日期');
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const formatter = getLunarFormatter();
  if (formatter) {
    try {
      // 固定在北京时间正午格式化，避免用户所在时区造成跨日。
      const normalized = new Date(Date.UTC(year, month - 1, day, 4));
      const parts = formatter.formatToParts(normalized) as { type: string; value: string }[];
      const relatedYear = Number(parts.find((part) => part.type === 'relatedYear')?.value);
      const yearName = parts.find((part) => part.type === 'yearName')?.value;
      const monthName = parts.find((part) => part.type === 'month')?.value ?? '';
      const lunarDay = Number(parts.find((part) => part.type === 'day')?.value);
      if (Number.isFinite(relatedYear)) {
        const isLeapMonth = monthName.startsWith('闰');
        const plainMonthName = isLeapMonth ? monthName.slice(1) : monthName;
        return {
          lunarYear: relatedYear,
          monthName,
          lunarMonth: LUNAR_MONTH_NUMBER[plainMonthName] ?? Number.NaN,
          lunarDay: Number.isFinite(lunarDay) ? lunarDay : Number.NaN,
          isLeapMonth,
          yearName: yearName ?? getGanzhiYear(relatedYear),
        };
      }
    } catch {
      // 继续走兜底逻辑
    }
  }
  const lunarYear = fallbackLunarYear(year, month, day);
  return {
    lunarYear,
    monthName: '农历',
    lunarMonth: Number.NaN,
    lunarDay: Number.NaN,
    isLeapMonth: false,
    yearName: getGanzhiYear(lunarYear),
  };
}

// ---------- 二十四节气（1900–2100 近似公式） ----------

const SOLAR_TERM_NAMES = [
  '小寒',
  '大寒',
  '立春',
  '雨水',
  '惊蛰',
  '春分',
  '清明',
  '谷雨',
  '立夏',
  '小满',
  '芒种',
  '夏至',
  '小暑',
  '大暑',
  '立秋',
  '处暑',
  '白露',
  '秋分',
  '寒露',
  '霜降',
  '立冬',
  '小雪',
  '大雪',
  '冬至',
] as const;

/** 1900 年起各节气相对基准的分钟偏移（经典近似算法）。 */
const SOLAR_TERM_MINUTES = [
  0, 21208, 42467, 63836, 85337, 107014, 128867, 150921, 173149, 195551, 218072, 240693,
  263343, 285989, 308563, 331033, 353350, 375494, 397447, 419210, 440795, 462224, 483532, 504758,
] as const;

const SOLAR_TERM_BASE_UTC = Date.UTC(1900, 0, 6, 2, 5);
const TROPICAL_YEAR_MS = 31556925974.7;

/** 近似计算节气时间戳；读取其 UTC 年月日即北京时间日期。 */
function solarTermPseudoDate(year: number, index: number): Date {
  return new Date(
    SOLAR_TERM_BASE_UTC + TROPICAL_YEAR_MS * (year - 1900) + SOLAR_TERM_MINUTES[index]! * 60_000,
  );
}

function assertSupportedYear(year: number): void {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    throw new RangeError('节气查询支持 1900–2100 年');
  }
}

/** 返回某公历年的 24 节气（按小寒→冬至顺序）。 */
export function getSolarTerms(year: number): SolarTerm[] {
  assertSupportedYear(year);
  return SOLAR_TERM_NAMES.map((name, index) => {
    const date = solarTermPseudoDate(year, index);
    return {
      index,
      name,
      date: `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`,
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
  });
}

/** 找到公历日期当天所在节气与下一个节气（跨年自动取前后一年）。 */
export function getSolarTermAround(date: Date): { current: SolarTerm; next: SolarTerm } {
  if (Number.isNaN(date.getTime())) throw new RangeError('无效日期');
  const year = date.getFullYear();
  const iso = `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  assertSupportedYear(year);
  const terms = [
    ...getSolarTerms(Math.max(1900, year - 1)),
    ...getSolarTerms(year),
    ...getSolarTerms(Math.min(2100, year + 1)),
  ];
  let current = terms[0]!;
  let next = terms[terms.length - 1]!;
  for (const term of terms) {
    if (term.date <= iso) current = term;
    if (term.date > iso) {
      next = term;
      break;
    }
  }
  return { current, next };
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const;

/** 给定公历日期，汇总星座、生肖、干支、节气等速查信息。 */
export function getCalendarInfo(date: Date): CalendarInfo {
  if (Number.isNaN(date.getTime())) throw new RangeError('无效日期');
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const lunar = getLunarInfo(date);
  const { current, next } = getSolarTermAround(date);
  return {
    date: `${year}-${pad2(month)}-${pad2(day)}`,
    weekday: WEEKDAYS[date.getDay()]!,
    lunar,
    zodiacSign: getZodiacSign(month, day),
    zodiac: getChineseZodiac(lunar.lunarYear),
    ganzhi: getGanzhiYear(lunar.lunarYear),
    currentSolarTerm: current,
    nextSolarTerm: next,
  };
}

export const SOLAR_TERM_LIST: readonly string[] = SOLAR_TERM_NAMES;
