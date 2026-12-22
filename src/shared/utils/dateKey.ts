/** 本地日期键（YYYY-MM-DD）与日历日差工具：全站习惯 / 纪念日 / 人生小格共用。 */

export const DAY_MS = 24 * 60 * 60 * 1000;

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 以本地时区把 Date 格式化为 YYYY-MM-DD（不经过 UTC，避免跨日偏移）。 */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** 严格解析 YYYY-MM-DD；非法或真实不存在的日期（如 2025-02-30）返回 null。 */
export function parseDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidDateKey(key: unknown): key is string {
  return typeof key === 'string' && parseDateKey(key) !== null;
}

/** 把日期键映射为 UTC 毫秒（只取年月日，避开夏令时影响）。 */
export function dateKeyToUtcMs(key: string): number {
  const date = parseDateKey(key);
  if (!date) return Number.NaN;
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/** 两个日期键之间完整经过的日历天数（to - from，可为负）。 */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const from = dateKeyToUtcMs(fromKey);
  const to = dateKeyToUtcMs(toKey);
  if (Number.isNaN(from) || Number.isNaN(to)) return Number.NaN;
  return Math.round((to - from) / DAY_MS);
}

/** 日期键加减 N 天，返回新的日期键。 */
export function addDaysToKey(key: string, days: number): string {
  const base = dateKeyToUtcMs(key);
  if (Number.isNaN(base)) return key;
  const shifted = new Date(base + Math.trunc(days) * DAY_MS);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

/** 星期索引：周一 = 0 … 周日 = 6（用于周视图对齐）。 */
export function weekdayIndex(key: string): number {
  const ms = dateKeyToUtcMs(key);
  if (Number.isNaN(ms)) return 0;
  return (new Date(ms).getUTCDay() + 6) % 7;
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

/** 闰年判断。 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** 某年某月的天数。 */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}
