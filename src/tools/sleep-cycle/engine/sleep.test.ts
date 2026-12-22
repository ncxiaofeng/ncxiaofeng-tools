import { describe, expect, it } from 'vitest';
import {
  BREATHING_PATTERN_MAP,
  DEFAULT_SLEEP_SETTINGS,
  breathingStateAt,
  formatHHMM,
  nextOccurrenceOfTime,
  recommendBedTimes,
  recommendWakeTimes,
  relativeDayLabel,
  sanitizeSleepSettings,
  sleepDurationLabel,
} from './sleep';

describe('sleep-cycle 纯逻辑', () => {
  it('现在睡 → 几点醒：入睡耗时 + 4/5/6 个 90 分钟周期，跨午夜计算', () => {
    const now = new Date(2025, 0, 10, 23, 50, 0);
    const plan = recommendWakeTimes(now, 15);
    expect(formatHHMM(plan.sleepAt)).toBe('00:05');
    expect(plan.recommendations.map((item) => item.cycles)).toEqual([4, 5, 6]);
    expect(formatHHMM(plan.recommendations[0]!.time)).toBe('06:05');
    expect(formatHHMM(plan.recommendations[1]!.time)).toBe('07:35');
    expect(formatHHMM(plan.recommendations[2]!.time)).toBe('09:05');
    expect(plan.recommendations.map((item) => item.isBest)).toEqual([false, true, false]);
    expect(relativeDayLabel(plan.recommendations[0]!.time, now)).toBe('明天');
    expect(plan.recommendations[0]!.sleepDurationMinutes).toBe(360);
  });

  it('几点起 → 几点睡：向前推算并跨午夜到前一天', () => {
    const wake = new Date(2025, 0, 11, 7, 0, 0);
    const plan = recommendBedTimes(wake, 15);
    expect(plan.recommendations.map((item) => item.cycles)).toEqual([4, 5, 6]);
    expect(formatHHMM(plan.recommendations[0]!.time)).toBe('00:45');
    expect(formatHHMM(plan.recommendations[1]!.time)).toBe('23:15');
    expect(formatHHMM(plan.recommendations[2]!.time)).toBe('21:45');
    expect(plan.recommendations[1]!.time.getDate()).toBe(10);
    expect(plan.recommendations[0]!.time.getDate()).toBe(11);
    expect(relativeDayLabel(plan.recommendations[1]!.time, wake)).toBe('昨天');
  });

  it('入睡耗时参与双向换算并可夹紧', () => {
    const now = new Date(2025, 0, 10, 22, 30, 0);
    const wakePlan = recommendWakeTimes(now, 0);
    expect(formatHHMM(wakePlan.sleepAt)).toBe('22:30');
    expect(formatHHMM(wakePlan.recommendations[0]!.time)).toBe('04:30');

    const withLongLatency = recommendWakeTimes(now, 999);
    expect(formatHHMM(withLongLatency.sleepAt)).toBe('23:30');

    const bedPlan = recommendBedTimes(new Date(2025, 0, 11, 7, 0, 0), 0);
    expect(formatHHMM(bedPlan.recommendations[1]!.time)).toBe('23:30');
  });

  it('“几点起”的日期落到下一次出现时刻（今天已过则明天）', () => {
    const now = new Date(2025, 0, 11, 8, 0, 0);
    expect(formatHHMM(nextOccurrenceOfTime('07:00', now))).toBe('07:00');
    expect(nextOccurrenceOfTime('07:00', now).getDate()).toBe(12);
    expect(nextOccurrenceOfTime('09:30', now).getDate()).toBe(11);
    // 非法时间回落默认 07:00
    expect(formatHHMM(nextOccurrenceOfTime('bad', now))).toBe('07:00');
  });

  it('相对日标签覆盖昨天 / 今天 / 明天', () => {
    const now = new Date(2025, 0, 11, 12, 0, 0);
    expect(relativeDayLabel(new Date(2025, 0, 10, 23, 0), now)).toBe('昨天');
    expect(relativeDayLabel(new Date(2025, 0, 11, 6, 0), now)).toBe('今天');
    expect(relativeDayLabel(new Date(2025, 0, 12, 6, 0), now)).toBe('明天');
  });

  it('时长格式化', () => {
    expect(sleepDurationLabel(450)).toBe('7 小时 30 分钟');
    expect(sleepDurationLabel(360)).toBe('6 小时');
    expect(sleepDurationLabel(45)).toBe('45 分钟');
    expect(sleepDurationLabel(-5)).toBe('0 分钟');
  });

  it('4-7-8 呼吸阶段按时长循环', () => {
    const pattern = BREATHING_PATTERN_MAP['478'];
    expect(breathingStateAt(0, pattern)).toMatchObject({
      phaseIndex: 0,
      phase: { label: '吸气', seconds: 4 },
      remainingSeconds: 4,
      cycle: 1,
    });
    expect(breathingStateAt(3.9, pattern).phaseIndex).toBe(0);
    expect(breathingStateAt(3.9, pattern).remainingSeconds).toBe(1);
    expect(breathingStateAt(4, pattern)).toMatchObject({
      phaseIndex: 1,
      remainingSeconds: 7,
    });
    expect(breathingStateAt(11, pattern)).toMatchObject({
      phaseIndex: 2,
      phase: { label: '呼气', seconds: 8 },
      remainingSeconds: 8,
    });
    expect(breathingStateAt(19, pattern)).toMatchObject({ phaseIndex: 0, cycle: 2 });
  });

  it('Box Breathing 四阶段 4-4-4-4 循环', () => {
    const pattern = BREATHING_PATTERN_MAP.box;
    expect(breathingStateAt(0, pattern).phaseIndex).toBe(0);
    expect(breathingStateAt(4, pattern).phaseIndex).toBe(1);
    expect(breathingStateAt(8, pattern).phaseIndex).toBe(2);
    expect(breathingStateAt(12, pattern).phaseIndex).toBe(3);
    expect(breathingStateAt(16, pattern)).toMatchObject({ phaseIndex: 0, cycle: 2 });
  });

  it('设置收敛处理坏数据', () => {
    expect(sanitizeSleepSettings(null)).toEqual(DEFAULT_SLEEP_SETTINGS);
    expect(
      sanitizeSleepSettings({ fallAsleepMinutes: 999, view: 'x', wakeTime: '25:00', pattern: 'box' }),
    ).toEqual({
      fallAsleepMinutes: 60,
      view: 'wake',
      wakeTime: '07:00',
      pattern: 'box',
    });
    expect(
      sanitizeSleepSettings({ fallAsleepMinutes: -5, view: 'bed', wakeTime: '06:30', pattern: '478' }),
    ).toEqual({
      fallAsleepMinutes: 0,
      view: 'bed',
      wakeTime: '06:30',
      pattern: '478',
    });
  });
});
