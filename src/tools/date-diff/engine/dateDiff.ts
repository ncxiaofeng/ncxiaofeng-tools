import { pad2 } from '../../../shared/utils/dateKey';

/**
 * 日期差与时间戳纯逻辑：
 * - 纯日期运算统一使用 UTC 午夜毫秒差，彻底避开本地时区 / 夏令时偏移；
 * - 工作日定义为周一至周五，计数语义为「不含起始日、含结束日」，与「加 N 个工作日」一致；
 * - 时间戳转换提供 Unix 秒 / 毫秒、ISO-8601 与本地时间的双向互转。
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Unix 秒 / 毫秒自动识别阈值：绝对值小于 1e11 视为秒（约公元 5138 年）。 */
export const AUTO_SECONDS_LIMIT = 1e11;

export type TimestampUnit = 'auto' | 's' | 'ms';

/** 严格解析 YYYY-MM-DD 为 UTC 午夜毫秒；非法或不存在日期返回 null。 */
export function parseDateKeyUtc(key: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const date = new Date(ms);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

export function dateKeyFromUtcMs(ms: number): string {
  const date = new Date(ms);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** 两个日期键之间的总天数（to − from，可为负）；非法日期返回 NaN。 */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const from = parseDateKeyUtc(fromKey);
  const to = parseDateKeyUtc(toKey);
  if (from === null || to === null) return Number.NaN;
  return Math.round((to - from) / DAY_MS);
}

/** 两个日期键之间的周数（to − from，可为小数）。 */
export function weeksBetweenKeys(fromKey: string, toKey: string): number {
  return daysBetweenKeys(fromKey, toKey) / 7;
}

export function isWeekendUtcMs(ms: number): boolean {
  const weekday = new Date(ms).getUTCDay();
  return weekday === 0 || weekday === 6;
}

/** 从 startMs 起向后 days 天（含结束日、不含起始日）的工作日数量。 */
function weekdaysAfter(startMs: number, days: number): number {
  let count = 0;
  let cursor = startMs;
  for (let index = 0; index < days; index += 1) {
    cursor += DAY_MS;
    if (!isWeekendUtcMs(cursor)) count += 1;
  }
  return count;
}

/** 两日期之间的工作日数量（不含起始日、含结束日；to < from 时为负数）。 */
export function workdaysBetweenKeys(fromKey: string, toKey: string): number {
  const from = parseDateKeyUtc(fromKey);
  const to = parseDateKeyUtc(toKey);
  if (from === null || to === null) return Number.NaN;
  if (from === to) return 0;
  const days = Math.round(Math.abs(to - from) / DAY_MS);
  const count = weekdaysAfter(Math.min(from, to), days);
  return from < to ? count : -count;
}

/** 日期键加减 N 天（UTC 计算，跨闰年 / 夏令时均准确）；非法日期原样返回。 */
export function addDaysToKey(key: string, days: number): string {
  const base = parseDateKeyUtc(key);
  if (base === null || !Number.isFinite(days)) return key;
  return dateKeyFromUtcMs(base + Math.trunc(days) * DAY_MS);
}

/**
 * 日期键加减 N 个工作日（跳过周六、周日）。
 * 起始日若是周末，正向推算会从下一个工作日起算；N=0 原样返回。
 */
export function addWorkdaysToKey(key: string, workdays: number): string {
  const base = parseDateKeyUtc(key);
  if (base === null || !Number.isFinite(workdays)) return key;
  let remaining = Math.abs(Math.trunc(workdays));
  if (remaining === 0) return key;
  const direction = workdays < 0 ? -1 : 1;
  let cursor = base;
  while (remaining > 0) {
    cursor += direction * DAY_MS;
    if (!isWeekendUtcMs(cursor)) remaining -= 1;
  }
  return dateKeyFromUtcMs(cursor);
}

/** 日期键对应的星期索引（周一 = 0 … 周日 = 6）。 */
export function weekdayIndexForKey(key: string): number {
  const ms = parseDateKeyUtc(key);
  if (ms === null) return 0;
  return (new Date(ms).getUTCDay() + 6) % 7;
}

/** 毫秒时间戳是否落在合法 Date 范围内。 */
export function isValidTimestampMs(ms: number): boolean {
  return Number.isFinite(ms) && Math.abs(ms) <= 8.64e15;
}

export function msToUnixSeconds(ms: number): number {
  return Math.floor(ms / 1000);
}

export function unixSecondsToMs(seconds: number): number {
  return Math.round(seconds * 1000);
}

export function msToIso(ms: number): string {
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

/** 解析 ISO-8601（支持日期或日期时间，带 Z / 时区偏移），严格校验不存在的日期。 */
export function isoToMs(text: string): number | null {
  const value = text.trim();
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(
      value,
    );
  if (!match) return null;
  if (parseDateKeyUtc(`${match[1]}-${match[2]}-${match[3]}`) === null) return null;
  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] === undefined ? 0 : Number(match[6]);
    if (hour > 23 || minute > 59 || second > 59) return null;
    const zone = match[8];
    if (zone && zone !== 'Z') {
      const digits = zone.slice(1).replace(':', '');
      if (Number(digits.slice(0, 2)) > 23 || Number(digits.slice(2, 4)) > 59) return null;
    }
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** 以本地时区格式化为 YYYY-MM-DD HH:mm:ss。 */
export function formatLocalDateTime(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/** 供 <input type="datetime-local"> 使用的本地时间值 YYYY-MM-DDTHH:mm:ss。 */
export function toLocalInputValue(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/** 解析本地时间（YYYY-MM-DDTHH:mm[:ss] 或空格分隔）为毫秒。 */
export function parseLocalDateTime(text: string): number | null {
  const value = text.trim().replace(' ', 'T');
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  ];
  const second = match[6] === undefined ? 0 : Number(match[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const date = new Date(year, month - 1, day, hour, minute, second, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute ||
    date.getSeconds() !== second
  ) {
    return null;
  }
  return date.getTime();
}

/**
 * 解析时间戳输入字符串：auto 模式按绝对值是否小于 1e11 自动区分秒 / 毫秒。
 * 非法输入或超出 Date 范围返回 null。
 */
export function parseTimestampInput(text: string, unit: TimestampUnit = 'auto'): number | null {
  const value = text.trim();
  if (!/^-?\d+(\.\d+)?$/.test(value)) return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  let ms: number;
  if (unit === 's') ms = unixSecondsToMs(numeric);
  else if (unit === 'ms') ms = Math.round(numeric);
  else ms = Math.abs(numeric) < AUTO_SECONDS_LIMIT ? unixSecondsToMs(numeric) : Math.round(numeric);
  return isValidTimestampMs(ms) ? ms : null;
}
