import { describe, expect, it } from 'vitest';
import {
  calcApr,
  calcCompound,
  compareUnitPrices,
  estimateElectricity,
  presentValue,
} from './finance';

describe('finance-calc 复利与定投', () => {
  it('一次性本金按年复利 10% 一年：10000 → 11047.13', () => {
    const result = calcCompound({ principal: 10000, monthlyContribution: 0, annualRatePct: 10, years: 1 });
    expect(result.finalAmount).toBeCloseTo(11047.13, 1);
    expect(result.totalInvested).toBe(10000);
    expect(result.totalInterest).toBeCloseTo(1047.13, 1);
    expect(result.years).toHaveLength(1);
    expect(result.years[0]!.year).toBe(1);
    expect(result.months).toBe(12);
  });

  it('每月定投 1000、年化 8%、10 年：期末总额与投入本金', () => {
    const result = calcCompound({ principal: 10000, monthlyContribution: 1000, annualRatePct: 8, years: 10 });
    expect(result.months).toBe(120);
    expect(result.totalInvested).toBe(130000);
    expect(result.finalAmount).toBeCloseTo(205142.44, 1);
    expect(result.totalInterest).toBeCloseTo(75142.44, 1);
    expect(result.years).toHaveLength(10);
    expect(result.years[0]!.year).toBe(1);
    expect(result.years[0]!.balance).toBeCloseTo(23279.92, 1);
    expect(result.years[9]!.balance).toBeCloseTo(result.finalAmount, 6);
    expect(result.years[9]!.contributed).toBe(130000);
    // 期末总额 = 本金复利 + 定投年金公式的闭式解
    const i = 0.08 / 12;
    const n = 120;
    const closed =
      10000 * Math.pow(1 + i, n) + 1000 * ((Math.pow(1 + i, n) - 1) / i);
    expect(result.finalAmount).toBeCloseTo(closed, 6);
  });

  it('0% 收益率下只累计本金；支持小数年限', () => {
    const zero = calcCompound({ principal: 0, monthlyContribution: 1000, annualRatePct: 0, years: 1 });
    expect(zero.finalAmount).toBe(12000);
    expect(zero.totalInvested).toBe(12000);
    expect(zero.totalInterest).toBe(0);
    const half = calcCompound({ principal: 5000, monthlyContribution: 0, annualRatePct: 12, years: 0.5 });
    expect(half.months).toBe(6);
    expect(half.years).toHaveLength(1);
    expect(half.finalAmount).toBeCloseTo(5000 * Math.pow(1.01, 6), 6);
  });

  it('非法输入明确抛错', () => {
    expect(() => calcCompound({ principal: -1, monthlyContribution: 0, annualRatePct: 5, years: 1 })).toThrow();
    expect(() => calcCompound({ principal: 1000, monthlyContribution: 0, annualRatePct: 5, years: 0 })).toThrow();
    expect(() => calcCompound({ principal: 1000, monthlyContribution: 0, annualRatePct: NaN, years: 1 })).toThrow();
  });
});

describe('finance-calc 分期真实年化 APR（IRR 反推）', () => {
  it('借款 10000、每期 1000、12 期：月利率约 2.9229%，名义 35.07%，有效 41.30%', () => {
    const result = calcApr({ principal: 10000, payment: 1000, periods: 12 });
    expect(result.totalRepayment).toBe(12000);
    expect(result.totalInterest).toBe(2000);
    expect(result.monthlyRate).toBeCloseTo(0.02922854076913372, 9);
    expect(result.nominalApr).toBeCloseTo(0.3507424892296046, 9);
    expect(result.effectiveApr).toBeCloseTo(0.4129989841496158, 9);
    // 反推精度：代回等额本息现值公式，误差 < 0.01%
    const reconstructed = presentValue(1000, 12, result.monthlyRate);
    expect(Math.abs(reconstructed - 10000) / 10000).toBeLessThan(1e-8);
    expect(Math.abs(result.nominalApr - result.monthlyRate * 12)).toBeLessThan(1e-12);
    expect(Math.abs(result.effectiveApr - (Math.pow(1 + result.monthlyRate, 12) - 1))).toBeLessThan(1e-12);
  });

  it('已知案例：借款 10000、每期 900、12 期 → 月利率约 1.2043%，名义 14.45%，有效 15.45%', () => {
    const result = calcApr({ principal: 10000, payment: 900, periods: 12 });
    expect(result.monthlyRate).toBeCloseTo(0.012043456781419139, 9);
    expect(result.nominalApr).toBeCloseTo(0.14452148137702966, 9);
    expect(result.effectiveApr).toBeCloseTo(0.15448936399925683, 9);
    expect(presentValue(900, 12, result.monthlyRate)).toBeCloseTo(10000, 6);
  });

  it('A × n = P 时月利率为 0；A × n < P 时无解并报错', () => {
    const zero = calcApr({ principal: 12000, payment: 1000, periods: 12 });
    expect(zero.monthlyRate).toBe(0);
    expect(zero.nominalApr).toBe(0);
    expect(zero.effectiveApr).toBe(0);
    expect(() => calcApr({ principal: 12000, payment: 900, periods: 12 })).toThrow(/无法反推非负利率/);
  });

  it('单期与 24 期案例可反推', () => {
    // n=1：P = A / (1+r) → r = A/P − 1
    const single = calcApr({ principal: 1000, payment: 1100, periods: 1 });
    expect(single.monthlyRate).toBeCloseTo(0.1, 10);
    const long = calcApr({ principal: 10000, payment: 500, periods: 24 });
    expect(long.monthlyRate).toBeCloseTo(0.01513084390230992, 9);
    expect(presentValue(500, 24, long.monthlyRate)).toBeCloseTo(10000, 6);
  });

  it('非法参数抛错', () => {
    expect(() => calcApr({ principal: 0, payment: 100, periods: 12 })).toThrow();
    expect(() => calcApr({ principal: 1000, payment: 0, periods: 12 })).toThrow();
    expect(() => calcApr({ principal: 1000, payment: 100, periods: 0 })).toThrow();
    expect(() => calcApr({ principal: 1000, payment: 100, periods: 2.5 })).toThrow();
  });
});

describe('finance-calc 比价与电费', () => {
  it('多规格商品自动计算单位单价并升序标记最划算项', () => {
    const rows = compareUnitPrices([
      { id: 'a', name: '小瓶 500ml', price: 3, quantity: 0.5, unit: 'L' },
      { id: 'b', name: '中瓶 1.5L', price: 8, quantity: 1.5, unit: 'L' },
      { id: 'c', name: '大瓶 2L', price: 10, quantity: 2, unit: 'L' },
      { id: 'bad', name: '无效', price: 0, quantity: 1, unit: 'L' },
    ]);
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.id)).toEqual(['c', 'b', 'a']);
    expect(rows[0]!.unitPrice).toBeCloseTo(5, 10);
    expect(rows[0]!.isBest).toBe(true);
    expect(rows[1]!.isBest).toBe(false);
    expect(rows[2]!.unitPrice).toBeCloseTo(6, 10);
    expect(rows[0]!.unitPriceLabel).toContain('元/L');
  });

  it('并列最划算时同时高亮', () => {
    const rows = compareUnitPrices([
      { id: 'a', name: 'A', price: 10, quantity: 2, unit: 'kg' },
      { id: 'b', name: 'B', price: 5, quantity: 1, unit: 'kg' },
    ]);
    expect(rows.filter((row) => row.isBest)).toHaveLength(2);
  });

  it('电费估算：日 / 月 / 年电费与电量', () => {
    const result = estimateElectricity({ watts: 1000, hoursPerDay: 2, pricePerKwh: 0.6 });
    expect(result.dailyKwh).toBeCloseTo(2, 10);
    expect(result.dailyCost).toBeCloseTo(1.2, 10);
    expect(result.monthlyKwh).toBeCloseTo(60, 10);
    expect(result.monthlyCost).toBeCloseTo(36, 10);
    expect(result.yearlyKwh).toBeCloseTo(730, 10);
    expect(result.yearlyCost).toBeCloseTo(438, 10);
  });

  it('支持自定义每月天数与非法输入报错', () => {
    const result = estimateElectricity({ watts: 2000, hoursPerDay: 1.5, pricePerKwh: 0.5, daysPerMonth: 31 });
    expect(result.dailyKwh).toBeCloseTo(3, 10);
    expect(result.monthlyCost).toBeCloseTo(46.5, 10);
    expect(() => estimateElectricity({ watts: 1000, hoursPerDay: 25, pricePerKwh: 0.5 })).toThrow();
    expect(() => estimateElectricity({ watts: 1000, hoursPerDay: 1, pricePerKwh: 0.5, daysPerMonth: 0 })).toThrow();
    expect(() => estimateElectricity({ watts: -5, hoursPerDay: 1, pricePerKwh: 0.5 })).toThrow();
  });
});
