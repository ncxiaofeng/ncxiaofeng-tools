import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  addDaysToKey,
  addWorkdaysToKey,
  dateKeyFromUtcMs,
  daysBetweenKeys,
  formatLocalDateTime,
  isoToMs,
  isValidTimestampMs,
  msToIso,
  msToUnixSeconds,
  parseDateKeyUtc,
  parseLocalDateTime,
  parseTimestampInput,
  toLocalInputValue,
  unixSecondsToMs,
  weekdayIndexForKey,
  weeksBetweenKeys,
  workdaysBetweenKeys,
} from './dateDiff';

describe('date-diff 日期纯逻辑', () => {
  it('闰年日期差：2024-02-28 → 2024-03-01 为 2 天，2023 年同期为 1 天', () => {
    expect(daysBetweenKeys('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetweenKeys('2023-02-28', '2023-03-01')).toBe(1);
    expect(daysBetweenKeys('2024-02-29', '2025-02-28')).toBe(365);
    expect(daysBetweenKeys('2025-03-01', '2024-02-28')).toBeLessThan(0);
    expect(weeksBetweenKeys('2025-01-01', '2025-01-15')).toBe(2);
  });

  it('非法日期返回 NaN，严格拒绝不存在的日期', () => {
    expect(parseDateKeyUtc('2024-02-30')).toBeNull();
    expect(parseDateKeyUtc('2024-2-3')).toBeNull();
    expect(daysBetweenKeys('2024-02-30', '2024-03-01')).toBeNaN();
    expect(daysBetweenKeys('bad', '2024-03-01')).toBeNaN();
    expect(workdaysBetweenKeys('bad', '2024-03-01')).toBeNaN();
  });

  it('UTC 午夜毫秒与日期键互转', () => {
    expect(parseDateKeyUtc('1970-01-01')).toBe(0);
    expect(parseDateKeyUtc('2024-02-29')).toBe(Date.UTC(2024, 1, 29));
    expect(dateKeyFromUtcMs(Date.UTC(2024, 1, 29))).toBe('2024-02-29');
    expect(dateKeyFromUtcMs(0)).toBe('1970-01-01');
    expect(parseDateKeyUtc('2024-03-01')! - parseDateKeyUtc('2024-02-28')!).toBe(2 * DAY_MS);
  });

  it('工作日计数排除周六日（不含起始日、含结束日）', () => {
    // 2024-03-01 是周五，到 2024-03-04 周一：只有周一 1 天
    expect(workdaysBetweenKeys('2024-03-01', '2024-03-04')).toBe(1);
    // 2025 年 1 月共 30 天跨度，其中 22 个工作日
    expect(workdaysBetweenKeys('2025-01-01', '2025-01-31')).toBe(22);
    // 同一日期为 0；反向为负
    expect(workdaysBetweenKeys('2025-01-31', '2025-01-31')).toBe(0);
    expect(workdaysBetweenKeys('2024-03-04', '2024-03-01')).toBe(-1);
    // 纯周末区间
    expect(workdaysBetweenKeys('2024-03-01', '2024-03-03')).toBe(0);
  });

  it('日期加减 N 天支持跨月、跨年与闰年', () => {
    expect(addDaysToKey('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysToKey('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDaysToKey('2023-02-28', 1)).toBe('2023-03-01');
    expect(addDaysToKey('2024-12-31', 1)).toBe('2025-01-01');
    expect(addDaysToKey('2025-01-01', -1)).toBe('2024-12-31');
    expect(addDaysToKey('2024-02-29', 366)).toBe('2025-03-01');
    expect(addDaysToKey('bad', 1)).toBe('bad');
  });

  it('日期加减 N 个工作日跳过周末（含负数与周末起点）', () => {
    // 2024-03-01 周五 + 1 个工作日 = 周一
    expect(addWorkdaysToKey('2024-03-01', 1)).toBe('2024-03-04');
    expect(addWorkdaysToKey('2024-03-01', 5)).toBe('2024-03-08');
    // 周一开始减 1 个工作日 = 上周五
    expect(addWorkdaysToKey('2024-03-04', -1)).toBe('2024-03-01');
    // 周末起点
    expect(addWorkdaysToKey('2024-03-02', 1)).toBe('2024-03-04');
    expect(addWorkdaysToKey('2024-03-03', -1)).toBe('2024-03-01');
    expect(addWorkdaysToKey('2024-03-01', 0)).toBe('2024-03-01');
    // 跨月
    expect(addWorkdaysToKey('2024-02-29', 1)).toBe('2024-03-01');
  });

  it('星期索引以周一为 0', () => {
    expect(weekdayIndexForKey('2024-03-01')).toBe(4); // 周五
    expect(weekdayIndexForKey('2024-03-03')).toBe(6); // 周日
    expect(weekdayIndexForKey('2024-03-04')).toBe(0); // 周一
  });
});

describe('date-diff 时间戳与本地时间', () => {
  it('Unix 秒 / 毫秒与 ISO-8601 互转（2024 闰日）', () => {
    const ms = Date.UTC(2024, 1, 29);
    expect(ms).toBe(1709164800000);
    expect(msToUnixSeconds(ms)).toBe(1709164800);
    expect(unixSecondsToMs(1709164800)).toBe(ms);
    expect(msToIso(ms)).toBe('2024-02-29T00:00:00Z');
    expect(isoToMs('2024-02-29T00:00:00Z')).toBe(ms);
    expect(isoToMs('2024-02-29T08:00:00+08:00')).toBe(ms);
    expect(isoToMs('2024-02-29')).toBe(ms);
    expect(msToIso(ms + 123)).toBe('2024-02-29T00:00:00.123Z');
  });

  it('时间戳自动识别秒 / 毫秒与指定单位', () => {
    expect(parseTimestampInput('1709164800')).toBe(1709164800000);
    expect(parseTimestampInput('1709164800000')).toBe(1709164800000);
    expect(parseTimestampInput('1709164800', 's')).toBe(1709164800000);
    expect(parseTimestampInput('1709164800000', 'ms')).toBe(1709164800000);
    expect(parseTimestampInput('1709164800', 'ms')).toBe(1709164800);
    expect(parseTimestampInput('1709164800.5', 's')).toBe(1709164800500);
    expect(parseTimestampInput('abc')).toBeNull();
    expect(parseTimestampInput('')).toBeNull();
    expect(parseTimestampInput('1e20')).toBeNull();
    expect(isValidTimestampMs(0)).toBe(true);
    expect(isValidTimestampMs(Number.NaN)).toBe(false);
    expect(isValidTimestampMs(9e15)).toBe(false);
  });

  it('ISO 解析拒绝非 ISO 字符串', () => {
    expect(isoToMs('not-a-date')).toBeNull();
    expect(isoToMs('2024/02/29')).toBeNull();
    expect(isoToMs('2024-02-30T00:00:00Z')).toBeNull();
    expect(isoToMs('2024-13-01')).toBeNull();
  });

  it('本地时间格式化与解析可逆（不依赖时区）', () => {
    const ms = new Date(2024, 1, 29, 23, 59, 58).getTime();
    expect(formatLocalDateTime(ms)).toBe('2024-02-29 23:59:58');
    expect(parseLocalDateTime(formatLocalDateTime(ms))).toBe(ms);
    const localInput = toLocalInputValue(ms);
    expect(localInput).toBe('2024-02-29T23:59:58');
    expect(parseLocalDateTime(localInput)).toBe(ms);
    expect(parseLocalDateTime('2024-02-29 08:05')).toBe(new Date(2024, 1, 29, 8, 5, 0, 0).getTime());
    expect(parseLocalDateTime('2024-02-30T00:00:00')).toBeNull();
    expect(parseLocalDateTime('2024-02-29T25:00:00')).toBeNull();
    expect(parseLocalDateTime('bad')).toBeNull();
  });
});
