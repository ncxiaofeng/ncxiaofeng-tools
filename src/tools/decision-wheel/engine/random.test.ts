import { describe, expect, it } from 'vitest';
import {
  DICE_SIDES,
  computeWheelTarget,
  drawUniqueNumbers,
  flipCoin,
  rollDie,
  secureRandomFloat,
  secureRandomInt,
} from './random';

describe('decision-wheel 加密随机源', () => {
  it('secureRandomInt 在闭区间内均匀取值且边界合法', () => {
    for (let index = 0; index < 300; index += 1) {
      const value = secureRandomInt(1, 6);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
    }
    expect(secureRandomInt(5, 5)).toBe(5);
    expect(secureRandomInt(0, 1)).toBeGreaterThanOrEqual(0);
    expect(() => secureRandomInt(1.5, 6)).toThrow();
    expect(() => secureRandomInt(6, 1)).toThrow();
    expect(secureRandomInt(1, 6, () => 0)).toBe(1);
  });

  it('secureRandomFloat 落在 [0, 1)', () => {
    for (let index = 0; index < 200; index += 1) {
      const value = secureRandomFloat();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('decision-wheel 抛硬币与多面骰子', () => {
  it('硬币只返回 heads / tails', () => {
    expect(flipCoin(() => 0)).toBe('heads');
    expect(flipCoin(() => 1)).toBe('tails');
    for (let index = 0; index < 100; index += 1) {
      expect(['heads', 'tails']).toContain(flipCoin());
    }
  });

  it('D4–D20 骰子结果位于 1..面数，非法面数报错', () => {
    expect(DICE_SIDES).toEqual([4, 6, 8, 10, 12, 20]);
    for (const sides of DICE_SIDES) {
      for (let index = 0; index < 100; index += 1) {
        const value = rollDie(sides);
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(sides);
      }
    }
    expect(() => rollDie(3)).toThrow();
    expect(() => rollDie(21)).toThrow();
    expect(() => rollDie(6.5)).toThrow();
  });
});

describe('decision-wheel 区间不重复抽取', () => {
  it('抽取结果不重复、不越界且数量正确', () => {
    const values = drawUniqueNumbers(1, 49, 6);
    expect(values).toHaveLength(6);
    expect(new Set(values).size).toBe(6);
    for (const value of values) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(49);
    }
  });

  it('支持抽满整个区间、边界区间与零个抽取', () => {
    const full = drawUniqueNumbers(1, 10, 10);
    expect([...full].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(drawUniqueNumbers(5, 5, 1)).toEqual([5]);
    expect(drawUniqueNumbers(1, 5, 0)).toEqual([]);
    expect(() => drawUniqueNumbers(1, 5, 6)).toThrow(/无法抽取/);
    expect(() => drawUniqueNumbers(5, 1, 1)).toThrow(/最小值/);
    expect(() => drawUniqueNumbers(1, 5, -1)).toThrow();
    expect(() => drawUniqueNumbers(1, 5, 1.5)).toThrow();
  });
});

describe('decision-wheel 转盘落点', () => {
  it('目标角度旋转后指针落在所选项扇区内部', () => {
    const count = 4;
    const index = 1;
    const target = computeWheelTarget({
      index,
      count,
      currentRotation: 0,
      turns: 5,
      rng: () => 0.5,
    });
    expect(target).toBe(2025);
    const segment = 360 / count;
    const landingAngle = (index * segment + segment * (0.15 + 0.7 * 0.5) + target) % 360;
    expect(landingAngle).toBeCloseTo(0, 10);
    expect(target % 360).toBe(225);
  });

  it('从任意当前角度出发都持续顺时针旋转并停在正确扇区', () => {
    const count = 6;
    for (const index of [0, 2, 5]) {
      const current = 137;
      const target = computeWheelTarget({ index, count, currentRotation: current, turns: 4, rng: () => 0.25 });
      expect(target).toBeGreaterThan(current);
      const segment = 360 / count;
      const local = index * segment + segment * (0.15 + 0.7 * 0.25);
      expect((local + target) % 360).toBeCloseTo(0, 8);
    }
    expect(() => computeWheelTarget({ index: 0, count: 1 })).toThrow();
    expect(() => computeWheelTarget({ index: 5, count: 4 })).toThrow();
    expect(() => computeWheelTarget({ index: 0, count: 4, turns: 99 })).toThrow();
  });
});
