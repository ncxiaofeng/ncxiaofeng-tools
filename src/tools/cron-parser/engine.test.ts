import { describe, expect, it } from 'vitest';
import {
  composeCronExpression,
  formatCountdown,
  formatRunDate,
  getNextRuns,
  parseCron,
} from './engine';

describe('cron-parser 纯算法引擎', () => {
  it('正确解析标准 5 位与带秒 6 位表达式及常用宏', () => {
    const p5 = parseCron('*/15 9-17 * * 1-5');
    expect(p5.ok).toBe(true);
    if (!p5.ok) return;
    expect(p5.cron.hasSeconds).toBe(false);
    expect(p5.cron.fields.minute.values).toEqual([0, 15, 30, 45]);
    expect(p5.cron.fields.hour.values).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(p5.cron.fields.dayOfWeek.values).toEqual([1, 2, 3, 4, 5]);
    expect(p5.cron.summary).toContain('执行');

    const p6 = parseCron('*/10 * * * * *');
    expect(p6.ok).toBe(true);
    if (!p6.ok) return;
    expect(p6.cron.hasSeconds).toBe(true);
    expect(p6.cron.fields.second.values).toEqual([0, 10, 20, 30, 40, 50]);
    expect(p6.cron.summary).toBe('每 10 秒执行一次');

    const macro = parseCron('@daily');
    expect(macro.ok).toBe(true);
    if (!macro.ok) return;
    expect(macro.cron.expression).toBe('0 0 * * *');
  });

  it('支持步长、区间、列表与月/周英文缩写以及星期 7 映射为周日 0', () => {
    const parsed = parseCron('0 8 1,15 JAN,JUN-AUG MON-FRI,7');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.cron.fields.dayOfMonth.values).toEqual([1, 15]);
    expect(parsed.cron.fields.month.values).toEqual([1, 6, 7, 8]);
    expect(parsed.cron.fields.dayOfWeek.values).toEqual([0, 1, 2, 3, 4, 5]);

    const sun7 = parseCron('0 12 * * 5-7');
    expect(sun7.ok).toBe(true);
    if (!sun7.ok) return;
    expect(sun7.cron.fields.dayOfWeek.values).toEqual([0, 5, 6]);
  });

  it('跨月、跨年与闰年 2 月 29 日触发时间精准推演', () => {
    // 跨年：2026-12-31 23:59 -> 2027-01-01 00:00
    const hourly = parseCron('0 0 1 1 *');
    expect(hourly.ok).toBe(true);
    if (!hourly.ok) return;
    const newYearRuns = getNextRuns(hourly.cron, 2, new Date(2026, 11, 31, 23, 59, 0));
    expect(newYearRuns.map((d) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()])).toEqual([
      [2027, 1, 1, 0],
      [2028, 1, 1, 0],
    ]);

    // 跨月（31 日）：跳过 2 月和 4 月
    const endOfMonth = parseCron('30 8 31 * *');
    expect(endOfMonth.ok).toBe(true);
    if (!endOfMonth.ok) return;
    const month31Runs = getNextRuns(endOfMonth.cron, 3, new Date(2026, 0, 31, 9, 0, 0));
    expect(month31Runs.map((d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()])).toEqual([
      [2026, 3, 31],
      [2026, 5, 31],
      [2026, 7, 31],
    ]);

    // 闰年 2 月 29 日
    const leap = parseCron('0 0 29 2 *');
    expect(leap.ok).toBe(true);
    if (!leap.ok) return;
    const leapRuns = getNextRuns(leap.cron, 3, new Date(2025, 0, 1, 0, 0, 0));
    expect(leapRuns.map((d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()])).toEqual([
      [2028, 2, 29],
      [2032, 2, 29],
      [2036, 2, 29],
    ]);
  });

  it('带秒 6 位推演与不存在日期（2 月 31 日）安全处理', () => {
    const secCron = parseCron('*/20 * * * * *');
    expect(secCron.ok).toBe(true);
    if (!secCron.ok) return;
    const from = new Date(2026, 4, 10, 12, 0, 5);
    const runs = getNextRuns(secCron.cron, 4, from);
    expect(runs.map((d) => [d.getMinutes(), d.getSeconds()])).toEqual([
      [0, 20],
      [0, 40],
      [1, 0],
      [1, 20],
    ]);

    const impossible = parseCron('0 0 31 2 *');
    expect(impossible.ok).toBe(true);
    if (!impossible.ok) return;
    expect(getNextRuns(impossible.cron, 5, new Date(2026, 0, 1))).toEqual([]);
  });

  it('拦截各类非法表达式并给出明确错误', () => {
    const invalids = [
      '',
      '* * * *',
      '* * * * * * *',
      '60 * * * *',
      '0 24 * * *',
      '0 0 0 * *',
      '0 0 32 * *',
      '0 0 * 13 *',
      '0 0 * * 8',
      '*/0 * * * *',
      '10-5 * * * *',
      '1,,2 * * * *',
      'abc * * * *',
    ];
    for (const expr of invalids) {
      const res = parseCron(expr);
      expect(res.ok, `表达式 ${expr} 应被判定为非法`).toBe(false);
    }
  });

  it('倒计时、时间格式化与字段拼合纯函数正常', () => {
    const base = new Date(2026, 5, 1, 10, 0, 0);
    const target = new Date(base.getTime() + (2 * 86400 + 3 * 3600 + 15 * 60 + 8) * 1000);
    expect(formatCountdown(target, base)).toBe('2 天 3 小时 15 分后');
    expect(formatCountdown(new Date(base.getTime() + 45_000), base)).toBe('45 秒后');
    expect(formatRunDate(base)).toContain('2026-06-01 10:00:00');

    expect(
      composeCronExpression(
        {
          second: '*/5',
          minute: '0',
          hour: '9',
          dayOfMonth: '*',
          month: '*',
          dayOfWeek: '1-5',
        },
        false,
      ),
    ).toBe('0 9 * * 1-5');
    expect(
      composeCronExpression(
        {
          second: '*/5',
          minute: '*',
          hour: '*',
          dayOfMonth: '*',
          month: '*',
          dayOfWeek: '*',
        },
        true,
      ),
    ).toBe('*/5 * * * * *');
  });
});
