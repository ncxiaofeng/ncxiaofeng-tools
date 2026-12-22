import { describe, expect, it } from 'vitest';
import {
  REACTION_ROUNDS,
  betterTime,
  generateSchulteGrid,
  isSchulteSize,
  judgeReactionClick,
  nextTarget,
  reactionStats,
  shuffle,
  type SchulteSize,
} from './schulte';

describe('schulte-grid 舒尔特方格生成', () => {
  it('3×3 / 4×4 / 5×5 均生成 1..n² 的无重复排列', () => {
    for (const size of [3, 4, 5] as const) {
      const grid = generateSchulteGrid(size, () => 0.314159);
      expect(grid).toHaveLength(size * size);
      expect([...grid].sort((a, b) => a - b)).toEqual(
        Array.from({ length: size * size }, (_, index) => index + 1),
      );
      expect(new Set(grid).size).toBe(size * size);
    }
    expect(isSchulteSize(3)).toBe(true);
    expect(isSchulteSize(6)).toBe(false);
    expect(() => generateSchulteGrid(6 as unknown as SchulteSize)).toThrow();
  });

  it('shuffle 不修改原数组，并支持确定性随机源', () => {
    const source = [1, 2, 3, 4];
    const shuffled = shuffle(source, () => 0);
    expect(source).toEqual([1, 2, 3, 4]);
    expect(shuffled).toEqual([2, 3, 4, 1]);
    expect(shuffle(source, () => 0.999)).toEqual([1, 2, 3, 4]);
  });

  it('nextTarget 严格递增并在完成后返回 null', () => {
    expect(nextTarget(0, 9)).toBe(1);
    expect(nextTarget(8, 9)).toBe(9);
    expect(nextTarget(9, 9)).toBeNull();
    expect(() => nextTarget(-1, 9)).toThrow();
  });
});

describe('schulte-grid 反应速度测试', () => {
  it('等待阶段点击判定为抢跑，ready 阶段点击得到毫秒成绩', () => {
    expect(judgeReactionClick('waiting', 1000, 0)).toEqual({ early: true });
    expect(judgeReactionClick('ready', 1240, 1000)).toEqual({ early: false, elapsedMs: 240 });
    expect(judgeReactionClick('ready', 900, 1000)).toEqual({ early: false, elapsedMs: 0 });
    expect(judgeReactionClick('ready', Number.NaN, 1000).early).toBe(true);
  });

  it('5 轮成绩计算均值与最佳，并忽略非法值', () => {
    expect(REACTION_ROUNDS).toBe(5);
    const stats = reactionStats([250, 300, 200, 400, 350]);
    expect(stats).toEqual({ rounds: 5, average: 300, best: 200 });
    expect(reactionStats([220, Number.NaN, -1, 280])).toEqual({
      rounds: 2,
      average: 250,
      best: 220,
    });
    expect(reactionStats([])).toEqual({ rounds: 0, average: 0, best: 0 });
  });

  it('本地最佳记录只保留更小值', () => {
    expect(betterTime(null, 280)).toBe(280);
    expect(betterTime(260, 300)).toBe(260);
    expect(betterTime(260, 220)).toBe(220);
    expect(betterTime(null, Number.NaN)).toBe(0);
  });
});
