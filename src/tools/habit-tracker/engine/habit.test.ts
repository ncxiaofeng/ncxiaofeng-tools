import { describe, expect, it } from 'vitest';
import {
  addDaysToKey,
  daysBetweenKeys,
  todayKey,
  weekdayIndex,
} from '../../../shared/utils/dateKey';
import {
  addHabit,
  buildHeatmap,
  completionRate,
  completionRateLastDays,
  computeStreaks,
  createEmptyHabitState,
  sanitizeHabitState,
  toggleHabitDate,
  updateHabit,
} from './habit';

describe('habit-tracker 纯逻辑', () => {
  it('连胜计算支持跨月与跨年', () => {
    const dates = ['2024-12-30', '2024-12-31', '2025-01-01'];
    expect(computeStreaks(dates, '2025-01-01')).toEqual({ current: 3, longest: 3 });
  });

  it('今天未打卡但昨天已打卡时保留连胜（宽容到当天结束）', () => {
    const dates = ['2025-01-13', '2025-01-14'];
    expect(computeStreaks(dates, '2025-01-15')).toEqual({ current: 2, longest: 2 });
  });

  it('昨天之前中断时当前连胜归零，最长连胜取历史最长连续段', () => {
    expect(computeStreaks(['2025-01-13'], '2025-01-15')).toEqual({ current: 0, longest: 1 });
    const dates = ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-05', '2025-01-06', '2025-01-07', '2025-01-08'];
    expect(computeStreaks(dates, '2025-01-10')).toEqual({ current: 0, longest: 4 });
  });

  it('忽略非法及未来日期，空数据返回 0', () => {
    expect(computeStreaks([], '2025-01-15')).toEqual({ current: 0, longest: 0 });
    expect(computeStreaks(['bad', '2025-01-20', '2025-01-14'], '2025-01-15')).toEqual({
      current: 1,
      longest: 1,
    });
  });

  it('近 52 周热力图固定 52 列 × 7 天并对齐周一', () => {
    const today = '2025-01-15';
    const heatmap = buildHeatmap(['2025-01-15', '2025-01-14', '2024-06-01'], today, 52);
    expect(heatmap.weeks).toHaveLength(52);
    expect(heatmap.weeks.every((week) => week.length === 7)).toBe(true);
    expect(heatmap.weeks[0]![0]!.date).toBe(addDaysToKey(today, -weekdayIndex(today) - 51 * 7));
    expect(heatmap.weeks[heatmap.weeks.length - 1]![6]!.date).toBe(
      addDaysToKey(today, 6 - weekdayIndex(today)),
    );

    const flat = heatmap.weeks.flat();
    expect(flat).toHaveLength(364);
    expect(flat.find((cell) => cell.date === today)?.done).toBe(true);
    expect(flat.find((cell) => cell.date === '2025-01-14')?.done).toBe(true);
    expect(flat.find((cell) => cell.date === '2024-06-01')?.done).toBe(true);
    // 当前周尚未到来的日期为 future，不显示已完成
    const tomorrow = flat.find((cell) => cell.date === addDaysToKey(today, 1));
    expect(tomorrow?.future).toBe(true);
    expect(tomorrow?.done).toBe(false);
    expect(heatmap.doneCount).toBe(3);
  });

  it('跨年 52 周热力图包含上一年数据且日期连续', () => {
    const heatmap = buildHeatmap([], '2025-01-01', 52);
    const flat = heatmap.weeks.flat();
    expect(flat[0]!.date < '2025-01-01').toBe(true);
    for (let index = 1; index < flat.length; index += 1) {
      expect(daysBetweenKeys(flat[index - 1]!.date, flat[index]!.date)).toBe(1);
    }
  });

  it('完成率按包含起止的区间计算', () => {
    expect(completionRate(['2025-01-01', '2025-01-03'], '2025-01-01', '2025-01-04')).toBe(0.5);
    expect(completionRate(['2025-01-01'], '2025-01-04', '2025-01-01')).toBe(0);
    expect(completionRateLastDays(['2025-01-01', '2025-01-03'], '2025-01-03', 3)).toBeCloseTo(2 / 3);
  });

  it('打卡 / 补签可切换，未来日期与未知习惯被忽略', () => {
    let state = createEmptyHabitState();
    state = addHabit(state, '阅读', '#3F8F5B', '2025-01-01', 'habit-1');
    expect(state.habits).toHaveLength(1);
    state = toggleHabitDate(state, 'habit-1', '2025-01-14', '2025-01-15');
    expect(state.checkins['habit-1']).toEqual(['2025-01-14']);
    state = toggleHabitDate(state, 'habit-1', '2025-01-20', '2025-01-15');
    expect(state.checkins['habit-1']).toEqual(['2025-01-14']);
    state = toggleHabitDate(state, 'missing', '2025-01-14', '2025-01-15');
    expect(state.checkins['habit-1']).toEqual(['2025-01-14']);
    state = toggleHabitDate(state, 'habit-1', '2025-01-14', '2025-01-15');
    expect(state.checkins['habit-1']).toEqual([]);
  });

  it('更新习惯与数据收敛处理非法字段', () => {
    let state = createEmptyHabitState();
    state = addHabit(state, '阅读', 'not-a-color', '2025-01-01', 'habit-1');
    expect(state.habits[0]!.color).toMatch(/^#[0-9A-F]{6}$/i);
    state = updateHabit(state, 'habit-1', { name: ' 读书 ', color: '#D93829' });
    expect(state.habits[0]).toMatchObject({ name: '读书', color: '#D93829' });

    const sanitized = sanitizeHabitState({
      habits: [
        { id: 'a', name: '跑步', color: 'bad', archived: 'yes' },
        { id: 'b', name: '', color: '#3F8F5B' },
      ],
      checkins: {
        a: ['2025-01-02', '2025-01-02', 'bad', '2999-01-01'],
        ghost: ['2025-01-02'],
      },
    });
    expect(sanitized.habits).toHaveLength(1);
    expect(sanitized.habits[0]).toMatchObject({ id: 'a', name: '跑步', archived: false });
    expect(sanitized.checkins.a).toEqual(['2025-01-02']);
    expect(sanitized.checkins.ghost).toBeUndefined();
    expect(sanitizeHabitState('bad')).toEqual(createEmptyHabitState());
  });

  it('默认今天键与 addDaysToKey 往返一致', () => {
    expect(todayKey(new Date(2025, 0, 15, 23, 59))).toBe('2025-01-15');
    expect(addDaysToKey('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysToKey('2024-02-29', 1)).toBe('2024-03-01');
  });
});
