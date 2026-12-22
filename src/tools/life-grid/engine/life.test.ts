import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIFE_SETTINGS,
  computeLifeStats,
  createLifeCells,
  elapsedCellsForStats,
  formatPercent,
  gridCellsForStats,
  percentForStats,
  sanitizeLifeSettings,
} from './life';

describe('life-grid 纯逻辑', () => {
  it('默认 80 岁对应 4160 个周格与 960 个月格', () => {
    const stats = computeLifeStats('', 80, '2025-01-01');
    expect(stats.totalWeeks).toBe(4160);
    expect(stats.totalMonths).toBe(960);
    expect(stats.elapsedWeeks).toBe(0);
    expect(stats.elapsedMonths).toBe(0);
    expect(stats.percentWeek).toBe(0);
    expect(stats.percentMonth).toBe(0);
  });

  it('按周与按月分别统计已度过数量与百分比', () => {
    const stats = computeLifeStats('1990-01-01', 80, '2025-01-01');
    // 1990-01-01 → 2025-01-01：35 年，其中 9 个闰日 = 12784 天
    expect(stats.elapsedDays).toBe(12784);
    expect(stats.elapsedWeeks).toBe(1826);
    expect(stats.remainingWeeks).toBe(4160 - 1826);
    expect(stats.elapsedMonths).toBe(420);
    expect(stats.remainingMonths).toBe(960 - 420);
    expect(stats.ageYears).toBe(35);
    expect(stats.percentWeek).toBeCloseTo(1826 / 4160, 12);
    expect(stats.percentMonth).toBeCloseTo(420 / 960, 12);
  });

  it('出生日期在未来时全部按 0 处理', () => {
    const stats = computeLifeStats('2025-01-10', 80, '2025-01-09');
    expect(stats.elapsedDays).toBe(0);
    expect(stats.elapsedWeeks).toBe(0);
    expect(stats.elapsedMonths).toBe(0);
    expect(stats.percentWeek).toBe(0);
  });

  it('超过预期寿命时夹紧到总数且百分比为 100%', () => {
    const stats = computeLifeStats('2000-01-01', 80, '2200-01-01');
    expect(stats.elapsedWeeks).toBe(stats.totalWeeks);
    expect(stats.remainingWeeks).toBe(0);
    expect(stats.elapsedMonths).toBe(stats.totalMonths);
    expect(stats.remainingMonths).toBe(0);
    expect(stats.percentWeek).toBe(1);
    expect(stats.percentMonth).toBe(1);
    expect(formatPercent(stats.percentWeek)).toBe('100.00%');
  });

  it('完整自然月边界：生日日未到不算完成当月', () => {
    expect(computeLifeStats('2000-01-31', 80, '2000-02-29').elapsedMonths).toBe(0);
    expect(computeLifeStats('2000-01-31', 80, '2000-03-01').elapsedMonths).toBe(1);
    expect(computeLifeStats('2000-02-29', 80, '2001-02-28').elapsedMonths).toBe(11);
    expect(computeLifeStats('2000-02-29', 80, '2001-03-01').elapsedMonths).toBe(12);
  });

  it('预期寿命夹紧到 50–120 并支持 120 岁网格', () => {
    expect(computeLifeStats('', 40, '2025-01-01').lifeYears).toBe(50);
    expect(computeLifeStats('', 999, '2025-01-01').lifeYears).toBe(120);
    expect(computeLifeStats('', 120, '2025-01-01').totalWeeks).toBe(6240);
    expect(computeLifeStats('', 120, '2025-01-01').totalMonths).toBe(1440);
  });

  it('网格格子数组数量与已度过边界正确', () => {
    const cells = createLifeCells(4160, 1826);
    expect(cells).toHaveLength(4160);
    expect(cells.filter((cell) => cell === 'elapsed')).toHaveLength(1826);
    expect(cells[1825]).toBe('elapsed');
    expect(cells[1826]).toBe('remaining');
    expect(cells[0]).toBe('elapsed');
    expect(cells[4159]).toBe('remaining');

    expect(createLifeCells(10, -5).every((cell) => cell === 'remaining')).toBe(true);
    expect(createLifeCells(10, 999).every((cell) => cell === 'elapsed')).toBe(true);
    expect(createLifeCells(0, 5)).toEqual([]);
  });

  it('视图辅助函数返回对应维度的数据', () => {
    const stats = computeLifeStats('1990-01-01', 80, '2025-01-01');
    expect(gridCellsForStats(stats, 'week')).toBe(4160);
    expect(gridCellsForStats(stats, 'month')).toBe(960);
    expect(elapsedCellsForStats(stats, 'week')).toBe(1826);
    expect(elapsedCellsForStats(stats, 'month')).toBe(420);
    expect(percentForStats(stats, 'week')).toBe(stats.percentWeek);
    expect(percentForStats(stats, 'month')).toBe(stats.percentMonth);
  });

  it('设置收敛对坏数据回落默认值', () => {
    expect(sanitizeLifeSettings(null)).toEqual(DEFAULT_LIFE_SETTINGS);
    expect(sanitizeLifeSettings({ birthDate: 'bad', lifeYears: 10, view: 'month' })).toEqual({
      birthDate: '',
      lifeYears: 50,
      view: 'month',
    });
    expect(sanitizeLifeSettings({ birthDate: '2025-01-01', lifeYears: 80, view: 'week' })).toEqual({
      birthDate: '2025-01-01',
      lifeYears: 80,
      view: 'week',
    });
  });

  it('百分比格式化处理边界与非法值', () => {
    expect(formatPercent(0)).toBe('0.00%');
    expect(formatPercent(1)).toBe('100.00%');
    expect(formatPercent(2)).toBe('100.00%');
    expect(formatPercent(Number.NaN)).toBe('0.00%');
  });
});
